import { router } from 'expo-router';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import ContactButton from '../components/ContactButton';

import { useEffect, useMemo, useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { auth, db } from '../firebaseConfig';

// Sekmeler
type TabType =
  | 'incoming'
  | 'sent'
  | 'active'
  | 'history';

// Takas durumları
type TradeStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'completed'
  | 'cancelled';

// Yapılabilecek işlemler
type ActionType =
  | 'accept'
  | 'reject'
  | 'withdraw'
  | 'cancel'
  | 'confirm';

// Takas veri modeli
type Trade = {
  id: string;
  senderId: string;
  senderEmail: string;
  receiverId: string;
  receiverEmail: string;
  offeredListingId: string;
  requestedListingId: string;
  message: string;
  status: TradeStatus;
  senderConfirmed: boolean;
  receiverConfirmed: boolean;
  createdAt?: {
    toMillis: () => number;
  } | null;
};

// Durum renkleri
const STATUS_INFO = {
  pending: {
    text: 'Beklemede',
    background: '#FEF3C7',
    color: '#92400E',
  },

  accepted: {
    text: 'Kabul Edildi',
    background: '#DBEAFE',
    color: '#1D4ED8',
  },

  rejected: {
    text: 'Reddedildi',
    background: '#FEE2E2',
    color: '#B91C1C',
  },

  completed: {
    text: 'Tamamlandı',
    background: '#DCFCE7',
    color: '#15803D',
  },

  cancelled: {
    text: 'İptal Edildi',
    background: '#E2E8F0',
    color: '#475569',
  },
};

export default function MyTradesScreen() {
  const [activeTab, setActiveTab] =
    useState<TabType>('incoming');

  const [sentTrades, setSentTrades] =
    useState<Trade[]>([]);

  const [receivedTrades, setReceivedTrades] =
    useState<Trade[]>([]);

  const [listingTitles, setListingTitles] = useState<
    Record<string, string>
  >({});

  const [sentLoading, setSentLoading] = useState(true);

  const [receivedLoading, setReceivedLoading] =
    useState(true);

  const [processingId, setProcessingId] =
    useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState('');

  const currentUserId = auth.currentUser?.uid;

  // Firebase'den teklifleri gerçek zamanlı getir
  useEffect(() => {
    if (!currentUserId) {
      setSentLoading(false);
      setReceivedLoading(false);
      return;
    }

    // Gönderilen teklifler
    const sentQuery = query(
      collection(db, 'tradeOffers'),
      where('senderId', '==', currentUserId)
    );

    // Gelen teklifler
    const receivedQuery = query(
      collection(db, 'tradeOffers'),
      where('receiverId', '==', currentUserId)
    );

    const unsubscribeSent = onSnapshot(
      sentQuery,
      (snapshot) => {
        const items = snapshot.docs.map(
          (document) =>
            ({
              ...document.data(),
              id: document.id,
            }) as Trade
        );

        setSentTrades(items);
        setSentLoading(false);
      },
      (error) => {
        console.log('Gönderilen teklif hatası:', error);

        setErrorMessage(
          'Gönderilen teklifler yüklenemedi.'
        );

        setSentLoading(false);
      }
    );

    const unsubscribeReceived = onSnapshot(
      receivedQuery,
      (snapshot) => {
        const items = snapshot.docs.map(
          (document) =>
            ({
              ...document.data(),
              id: document.id,
            }) as Trade
        );

        setReceivedTrades(items);
        setReceivedLoading(false);
      },
      (error) => {
        console.log('Gelen teklif hatası:', error);

        setErrorMessage(
          'Gelen teklifler yüklenemedi.'
        );

        setReceivedLoading(false);
      }
    );

    return () => {
      unsubscribeSent();
      unsubscribeReceived();
    };
  }, [currentUserId]);

  // Bütün takasları birleştir
  const allTrades = useMemo(() => {
    return [...sentTrades, ...receivedTrades].sort(
      (a, b) =>
        (b.createdAt?.toMillis() || 0) -
        (a.createdAt?.toMillis() || 0)
    );
  }, [sentTrades, receivedTrades]);

  // Bekleyen gelen teklif sayısı
  const incomingCount = receivedTrades.filter(
    (trade) => trade.status === 'pending'
  ).length;

  // Sekmeye göre filtreleme
  const filteredTrades = useMemo(() => {
    switch (activeTab) {
      case 'incoming':
        return allTrades.filter(
          (trade) =>
            trade.receiverId === currentUserId &&
            trade.status === 'pending'
        );

      case 'sent':
        return allTrades.filter(
          (trade) => trade.senderId === currentUserId
        );

      case 'active':
        return allTrades.filter(
          (trade) => trade.status === 'accepted'
        );

      case 'history':
        return allTrades.filter(
          (trade) =>
            trade.status === 'completed' ||
            trade.status === 'cancelled' ||
            trade.status === 'rejected'
        );
    }
  }, [activeTab, allTrades, currentUserId]);

  // İlan başlıklarını getir
  useEffect(() => {
    let cancelled = false;

    const fetchListingTitles = async () => {
      const ids = Array.from(
        new Set(
          filteredTrades.flatMap((trade) => [
            trade.offeredListingId,
            trade.requestedListingId,
          ])
        )
      );

      const titles: Record<string, string> = {};

      await Promise.all(
        ids.map(async (id) => {
          try {
            const snapshot = await getDoc(
              doc(db, 'listings', id)
            );

            titles[id] = snapshot.exists()
              ? snapshot.data().title
              : 'İlan kaldırılmış';
          } catch (error) {
            console.log('İlan bilgisi hatası:', error);

            titles[id] = 'Ürün bilgisi alınamadı';
          }
        })
      );

      if (!cancelled) {
        setListingTitles((previous) => ({
          ...previous,
          ...titles,
        }));
      }
    };

    fetchListingTitles();

    return () => {
      cancelled = true;
    };
  }, [filteredTrades]);

  // ==============================
  // TAKAS İŞLEMLERİ
  // ==============================

  const processTrade = async (
    tradeId: string,
    action: ActionType
  ) => {
    const user = auth.currentUser;

    if (!user || processingId) return;

    setProcessingId(tradeId);

    try {
      const result = await runTransaction(
        db,
        async (transaction) => {
          const tradeRef = doc(
            db,
            'tradeOffers',
            tradeId
          );

          const snapshot =
            await transaction.get(tradeRef);

          if (!snapshot.exists()) {
            throw new Error('Takas kaydı bulunamadı.');
          }

          const trade = snapshot.data();

          const isSender =
            trade.senderId === user.uid;

          const isReceiver =
            trade.receiverId === user.uid;

          if (!isSender && !isReceiver) {
            throw new Error(
              'Bu işlem için yetkiniz yok.'
            );
          }

          // ==============================
          // TEKLİFİ REDDET
          // ==============================

          if (action === 'reject') {
            if (
              !isReceiver ||
              trade.status !== 'pending'
            ) {
              throw new Error(
                'Bu teklif reddedilemez.'
              );
            }

            transaction.update(tradeRef, {
              status: 'rejected',
              updatedAt: serverTimestamp(),
            });

            return 'rejected';
          }

          // ==============================
          // TEKLİFİ GERİ ÇEK
          // ==============================

          if (action === 'withdraw') {
            if (
              !isSender ||
              trade.status !== 'pending'
            ) {
              throw new Error(
                'Teklif artık geri çekilemez.'
              );
            }

            transaction.update(tradeRef, {
              status: 'cancelled',
              updatedAt: serverTimestamp(),
            });

            return 'withdrawn';
          }

          // Takasa ait iki ilan
          const offeredRef = doc(
            db,
            'listings',
            trade.offeredListingId
          );

          const requestedRef = doc(
            db,
            'listings',
            trade.requestedListingId
          );

          const offeredSnapshot =
            await transaction.get(offeredRef);

          const requestedSnapshot =
            await transaction.get(requestedRef);

          if (
            !offeredSnapshot.exists() ||
            !requestedSnapshot.exists()
          ) {
            throw new Error(
              'Takasa ait ilanlardan biri bulunamadı.'
            );
          }

          const offered = offeredSnapshot.data();
          const requested = requestedSnapshot.data();

          // İlan sahiplerini kontrol et
          if (
            offered.ownerId !== trade.senderId ||
            requested.ownerId !== trade.receiverId
          ) {
            throw new Error(
              'İlan sahipliği bilgileri geçersiz.'
            );
          }

          // ==============================
          // TEKLİFİ KABUL ET
          // ==============================

          if (action === 'accept') {
            if (
              !isReceiver ||
              trade.status !== 'pending'
            ) {
              throw new Error(
                'Bu teklif kabul edilemez.'
              );
            }

            // İki ürün de aktif ve takasa açık olmalı
            if (
              offered.availability !== 'active' ||
              requested.availability !== 'active' ||
              !offered.isTradeable ||
              !requested.isTradeable ||
              offered.reservedTradeId !== null ||
              requested.reservedTradeId !== null
            ) {
              throw new Error(
                'Ürünlerden biri artık takasa uygun değil.'
              );
            }

            // Birinci ürünü rezerve et
            transaction.update(offeredRef, {
              availability: 'reserved',
              reservedTradeId: tradeId,
            });

            // İkinci ürünü rezerve et
            transaction.update(requestedRef, {
              availability: 'reserved',
              reservedTradeId: tradeId,
            });

            // Teklifi kabul et
            transaction.update(tradeRef, {
              status: 'accepted',
              updatedAt: serverTimestamp(),
            });

            return 'accepted';
          }

          // Bundan sonraki işlemler kabul edilmiş
          // takaslar için geçerlidir.
          if (trade.status !== 'accepted') {
            throw new Error(
              'Bu takas üzerinde işlem yapılamaz.'
            );
          }

          // Rezervasyon kontrolü
          if (
            offered.availability !== 'reserved' ||
            requested.availability !== 'reserved' ||
            offered.reservedTradeId !== tradeId ||
            requested.reservedTradeId !== tradeId
          ) {
            throw new Error(
              'Rezervasyon bilgileri geçersiz.'
            );
          }

          // ==============================
          // TAKASI İPTAL ET
          // ==============================

          if (action === 'cancel') {
            if (
              trade.senderConfirmed ||
              trade.receiverConfirmed
            ) {
              throw new Error(
                'Teslimat onayı başladığı için takas iptal edilemez.'
              );
            }

            // İki ürünü tekrar aktif yap
            transaction.update(offeredRef, {
              availability: 'active',
              reservedTradeId: null,
            });

            transaction.update(requestedRef, {
              availability: 'active',
              reservedTradeId: null,
            });

            transaction.update(tradeRef, {
              status: 'cancelled',
              updatedAt: serverTimestamp(),
            });

            return 'cancelled';
          }

          // ==============================
          // TESLİMAT ONAYI
          // ==============================

          if (action === 'confirm') {
            if (
              (isSender && trade.senderConfirmed) ||
              (isReceiver && trade.receiverConfirmed)
            ) {
              throw new Error(
                'Teslimatı zaten onayladınız.'
              );
            }

            const senderConfirmed = isSender
              ? true
              : trade.senderConfirmed === true;

            const receiverConfirmed = isReceiver
              ? true
              : trade.receiverConfirmed === true;

            const bothConfirmed =
              senderConfirmed && receiverConfirmed;

            // İki taraf da onayladıysa
            if (bothConfirmed) {
              transaction.update(offeredRef, {
                availability: 'traded',
                reservedTradeId: null,
              });

              transaction.update(requestedRef, {
                availability: 'traded',
                reservedTradeId: null,
              });
            }

            transaction.update(tradeRef, {
              senderConfirmed,
              receiverConfirmed,

              status: bothConfirmed
                ? 'completed'
                : 'accepted',

              updatedAt: serverTimestamp(),
            });

            return bothConfirmed
              ? 'completed'
              : 'confirmed';
          }

          throw new Error('Geçersiz işlem.');
        }
      );

      // İşlem sonrası kullanıcı bilgilendirmesi
      switch (result) {
        case 'accepted':
          Alert.alert(
            'Teklif Kabul Edildi',
            'Her iki ürün de rezerve edildi.'
          );

          setActiveTab('active');
          break;

        case 'rejected':
          Alert.alert(
            'Teklif Reddedildi',
            'Takas teklifi reddedildi.'
          );

          setActiveTab('history');
          break;

        case 'withdrawn':
          Alert.alert(
            'Başarılı',
            'Teklifiniz geri çekildi.'
          );
          break;

        case 'cancelled':
          Alert.alert(
            'Takas İptal Edildi',
            'Her iki ürün yeniden aktif hale getirildi.'
          );

          setActiveTab('history');
          break;

        case 'confirmed':
          Alert.alert(
            'Teslimat Onaylandı',
            'Karşı tarafın onayı bekleniyor.'
          );
          break;

        case 'completed':
          Alert.alert(
            'Takas Tamamlandı',
            'Her iki taraf teslimatı onayladı.'
          );

          setActiveTab('history');
          break;
      }
    } catch (error) {
      console.log('Takas işlemi hatası:', error);

      Alert.alert(
        'İşlem Başarısız',
        error instanceof Error
          ? error.message
          : 'Bir hata oluştu.'
      );
    } finally {
      setProcessingId(null);
    }
  };

  // İşlem öncesinde onay al
  const handleAction = (
    tradeId: string,
    action: ActionType
  ) => {
    const messages = {
      accept: {
        title: 'Teklifi Kabul Et',
        message:
          'Bu teklifi kabul etmek istiyor musunuz? İki ürün de rezerve edilecektir.',
        button: 'Kabul Et',
      },

      reject: {
        title: 'Teklifi Reddet',
        message:
          'Bu teklifi reddetmek istediğinizden emin misiniz?',
        button: 'Reddet',
      },

      withdraw: {
        title: 'Teklifi Geri Çek',
        message:
          'Gönderdiğiniz teklifi geri çekmek istiyor musunuz?',
        button: 'Geri Çek',
      },

      cancel: {
        title: 'Takası İptal Et',
        message:
          'Her iki ürün yeniden aktif olacak. Emin misiniz?',
        button: 'Takası İptal Et',
      },

      confirm: {
        title: 'Teslimat Onayı',
        message:
          'Ürünü teslim aldınız mı? Onaydan sonra takası tek taraflı iptal edemezsiniz.',
        button: 'Teslim Aldım',
      },
    };

    const selected = messages[action];

    Alert.alert(
      selected.title,
      selected.message,
      [
        {
          text: 'Vazgeç',
          style: 'cancel',
        },
        {
          text: selected.button,

          style:
            action === 'accept' ||
            action === 'confirm'
              ? 'default'
              : 'destructive',

          onPress: () =>
            processTrade(tradeId, action),
        },
      ]
    );
  };

  // Sekme bilgileri
  const tabs: {
    key: TabType;
    label: string;
  }[] = [
    {
      key: 'incoming',
      label:
        incomingCount > 0
          ? `Gelenler (${incomingCount})`
          : 'Gelenler',
    },
    {
      key: 'sent',
      label: 'Gönderilenler',
    },
    {
      key: 'active',
      label: 'Devam Edenler',
    },
    {
      key: 'history',
      label: 'Geçmiş',
    },
  ];

  const emptyMessages = {
    incoming: 'Bekleyen bir takas teklifiniz bulunmuyor.',
    sent: 'Henüz bir takas teklifi göndermediniz.',
    active: 'Devam eden bir takasınız bulunmuyor.',
    history: 'Takas geçmişiniz bulunmuyor.',
  };

  const loading = sentLoading || receivedLoading;

  return (
    <View style={styles.container}>

      {/* Üst başlık */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Text style={styles.backButtonText}>
            ‹ Geri
          </Text>
        </TouchableOpacity>

        <Text style={styles.heading}>
          Takaslarım
        </Text>
      </View>

      {/* Sekmeler */}
      <View style={styles.tabContainer}>
        {tabs.map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[
              styles.tab,
              activeTab === tab.key &&
                styles.activeTab,
            ]}
            onPress={() => setActiveTab(tab.key)}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === tab.key &&
                  styles.activeTabText,
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator
          size="large"
          color="#0C285A"
          style={styles.loader}
        />
      ) : errorMessage ? (
        <Text style={styles.emptyText}>
          {errorMessage}
        </Text>
      ) : filteredTrades.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>🤝</Text>

          <Text style={styles.emptyText}>
            {emptyMessages[activeTab]}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredTrades}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}

          renderItem={({ item }) => {
            const isSender =
              item.senderId === currentUserId;

            const myListingId = isSender
              ? item.offeredListingId
              : item.requestedListingId;

            const otherListingId = isSender
              ? item.requestedListingId
              : item.offeredListingId;

            const otherEmail = isSender
              ? item.receiverEmail
              : item.senderEmail;

            const myConfirmed = isSender
              ? item.senderConfirmed
              : item.receiverConfirmed;

            const otherConfirmed = isSender
              ? item.receiverConfirmed
              : item.senderConfirmed;

            const statusInfo =
              STATUS_INFO[item.status] ?? {
                text: 'Bilinmiyor',
                background: '#E2E8F0',
                color: '#475569',
              };

            const canCancel =
              item.status === 'accepted' &&
              !item.senderConfirmed &&
              !item.receiverConfirmed;

            const isProcessing =
              processingId === item.id;

            return (
              <View style={styles.card}>

                {/* Teklif başlığı */}
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>
                    🤝 Takas Teklifi
                  </Text>

                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor:
                          statusInfo.background,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: statusInfo.color },
                      ]}
                    >
                      {statusInfo.text}
                    </Text>
                  </View>
                </View>

                {/* Kullanıcının ürünü */}
                <View style={styles.productBox}>
                  <Text style={styles.productLabel}>
                    {item.status === 'completed'
                      ? 'Verdiğiniz Ürün'
                      : 'Sizin Ürününüz'}
                  </Text>

                  <Text style={styles.productName}>
                    {listingTitles[myListingId] ||
                      'Yükleniyor...'}
                  </Text>
                </View>

                <Text style={styles.swapIcon}>
                  ⇅
                </Text>

                {/* Karşı tarafın ürünü */}
                <View style={styles.productBox}>
                  <Text style={styles.productLabel}>
                    {item.status === 'completed'
                      ? 'Aldığınız Ürün'
                      : 'Karşı Tarafın Ürünü'}
                  </Text>

                  <Text style={styles.productName}>
                    {listingTitles[otherListingId] ||
                      'Yükleniyor...'}
                  </Text>
                </View>

                {/* Kullanıcı bilgileri */}
                <Text style={styles.userLabel}>
                  Karşı taraf
                </Text>

                <Text style={styles.email}>
                  {otherEmail}
                </Text>

                {/* Teklif mesajı */}
                {item.message ? (
                  <View style={styles.messageBox}>
                    <Text style={styles.productLabel}>
                      Teklif Mesajı
                    </Text>

                    <Text style={styles.messageText}>
                      {item.message}
                    </Text>
                  </View>
                ) : null}

                {/* Teklif tarihi */}
                {item.createdAt && (
                  <Text style={styles.dateText}>
                    {new Date(
                      item.createdAt.toMillis()
                    ).toLocaleDateString('tr-TR')}
                  </Text>
                )}

                <View style={styles.divider} />

                {/* GELEN TEKLİFLER */}
                {item.status === 'pending' &&
                  !isSender && (
                    <View style={styles.actionRow}>

                      <TouchableOpacity
                        style={[
                          styles.acceptButton,
                          styles.halfButton,
                        ]}
                        disabled={processingId !== null}
                        onPress={() =>
                          handleAction(
                            item.id,
                            'accept'
                          )
                        }
                      >
                        <Text
                          style={styles.acceptText}
                        >
                          ✓ Kabul Et
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.rejectButton,
                          styles.halfButton,
                        ]}
                        disabled={processingId !== null}
                        onPress={() =>
                          handleAction(
                            item.id,
                            'reject'
                          )
                        }
                      >
                        <Text
                          style={styles.rejectText}
                        >
                          ✕ Reddet
                        </Text>
                      </TouchableOpacity>

                    </View>
                  )}

                {/* GÖNDERİLEN TEKLİFLER */}
                {item.status === 'pending' &&
                  isSender && (
                    <>
                      <View style={styles.waitingBox}>
                        <Text style={styles.waitingText}>
                          Karşı tarafın cevabı bekleniyor.
                        </Text>
                      </View>

                      <TouchableOpacity
                        style={styles.cancelButton}
                        disabled={processingId !== null}
                        onPress={() =>
                          handleAction(
                            item.id,
                            'withdraw'
                          )
                        }
                      >
                        <Text style={styles.cancelText}>
                          Teklifi Geri Çek
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}

                {/* DEVAM EDEN TAKASLAR */}
                {item.status === 'accepted' && (
                  <>
                    <Text style={styles.confirmationTitle}>
                      Teslimat Durumu
                    </Text>

                    <View style={styles.confirmationRow}>
                      <Text style={styles.confirmationLabel}>
                        Sizin onayınız
                      </Text>

                      <Text
                        style={
                          myConfirmed
                            ? styles.confirmedText
                            : styles.waitingText
                        }
                      >
                        {myConfirmed
                          ? '✓ Onaylandı'
                          : 'Bekleniyor'}
                      </Text>
                    </View>

                    <View style={styles.confirmationRow}>
                      <Text style={styles.confirmationLabel}>
                        Karşı tarafın onayı
                      </Text>

                      <Text
                        style={
                          otherConfirmed
                            ? styles.confirmedText
                            : styles.waitingText
                        }
                      >
                        {otherConfirmed
                          ? '✓ Onaylandı'
                          : 'Bekleniyor'}
                      </Text>
                    </View>
                    <ContactButton email={otherEmail} />
                    {!myConfirmed ? (
                      <TouchableOpacity
                        style={styles.confirmButton}
                        disabled={processingId !== null}
                        onPress={() =>
                          handleAction(
                            item.id,
                            'confirm'
                          )
                        }
                      >
                        <Text
                          style={styles.confirmButtonText}
                        >
                          ✓ Teslim Aldım
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.waitingBox}>
                        <Text style={styles.waitingText}>
                          Karşı tarafın teslimat onayı
                          bekleniyor.
                        </Text>
                      </View>
                    )}

                    {canCancel && (
                      <TouchableOpacity
                        style={styles.cancelButton}
                        disabled={processingId !== null}
                        onPress={() =>
                          handleAction(
                            item.id,
                            'cancel'
                          )
                        }
                      >
                        <Text style={styles.cancelText}>
                          Takası İptal Et
                        </Text>
                      </TouchableOpacity>
                    )}
                  </>
                )}

                {/* TAMAMLANAN TAKASLAR */}
                {item.status === 'completed' && (
                  <View style={styles.completedBox}>
                    <Text style={styles.completedText}>
                      ✓ Takas başarıyla tamamlandı.
                    </Text>
                  </View>
                )}

                {/* İPTAL EDİLEN TAKASLAR */}
                {item.status === 'cancelled' && (
                  <View style={styles.cancelledBox}>
                    <Text style={styles.cancelledText}>
                      Bu takas işlemi iptal edildi.
                    </Text>
                  </View>
                )}

                {/* REDDEDİLEN TEKLİFLER */}
                {item.status === 'rejected' && (
                  <View style={styles.rejectedBox}>
                    <Text style={styles.rejectedText}>
                      {isSender
                        ? 'Takas teklifiniz reddedildi.'
                        : 'Bu teklifi reddettiniz.'}
                    </Text>
                  </View>
                )}

                {/* İşlem göstergesi */}
                {isProcessing && (
                  <ActivityIndicator
                    color="#0C285A"
                    style={{ marginTop: 12 }}
                  />
                )}

              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingTop: 60,
    paddingHorizontal: 18,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 22,
  },

  backButton: {
    backgroundColor: '#E2E8F0',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 9,
  },

  backButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },

  heading: {
    fontSize: 25,
    fontWeight: '800',
    color: '#0C285A',
  },

  // Sekmeler
  tabContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#E8EDF5',
    borderRadius: 12,
    padding: 4,
    marginBottom: 20,
  },

  tab: {
    width: '50%',
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },

  activeTab: {
    backgroundColor: '#0C285A',
  },

  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },

  activeTabText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  // Kart tasarımı
  listContent: {
    paddingBottom: 35,
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 2,
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowRadius: 5,
    shadowOffset: {
      width: 0,
      height: 2,
    },
  },

  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    flexWrap: 'wrap',
    gap: 6,
  },

  cardTitle: {
    fontSize: 17,
    color: '#0C285A',
    fontWeight: '700',
  },

  badge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
  },

  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },

  // Ürün bilgileri
  productBox: {
    backgroundColor: '#F1F5F9',
    padding: 13,
    borderRadius: 10,
  },

  productLabel: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 5,
  },

  productName: {
    color: '#1E293B',
    fontSize: 16,
    fontWeight: '700',
  },

  swapIcon: {
    fontSize: 25,
    color: '#0C285A',
    fontWeight: 'bold',
    textAlign: 'center',
    marginVertical: 5,
  },

  userLabel: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 16,
    marginBottom: 5,
  },

  email: {
    fontWeight: '600',
    color: '#334155',
    fontSize: 13,
  },

  messageBox: {
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 8,
    marginTop: 13,
  },

  messageText: {
    color: '#334155',
    fontSize: 13,
    lineHeight: 20,
  },

  dateText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 12,
  },

  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 16,
  },

  // Kabul ve ret butonları
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },

  halfButton: {
    flex: 1,
  },

  acceptButton: {
    backgroundColor: '#16A34A',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },

  acceptText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },

  rejectButton: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },

  rejectText: {
    color: '#DC2626',
    fontSize: 14,
    fontWeight: '700',
  },

  // Teslimat bilgileri
  confirmationTitle: {
    color: '#1E293B',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 13,
  },

  confirmationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },

  confirmationLabel: {
    color: '#475569',
    fontSize: 13,
  },

  confirmedText: {
    color: '#15803D',
    fontSize: 13,
    fontWeight: '700',
  },

  waitingText: {
    color: '#92400E',
    fontSize: 13,
    fontWeight: '600',
  },

  confirmButton: {
    backgroundColor: '#16A34A',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 12,
  },

  confirmButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  cancelButton: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 11,
  },

  cancelText: {
    color: '#DC2626',
    fontWeight: '700',
    fontSize: 14,
  },

  // Durum kutuları
  completedBox: {
    backgroundColor: '#DCFCE7',
    padding: 14,
    borderRadius: 9,
  },

  completedText: {
    color: '#15803D',
    fontWeight: '700',
    fontSize: 13,
    textAlign: 'center',
  },

  waitingBox: {
    backgroundColor: '#FEF3C7',
    padding: 13,
    borderRadius: 9,
    marginTop: 8,
  },

  cancelledBox: {
    backgroundColor: '#E2E8F0',
    padding: 14,
    borderRadius: 9,
  },

  cancelledText: {
    color: '#475569',
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '600',
  },

  rejectedBox: {
    backgroundColor: '#FEE2E2',
    padding: 14,
    borderRadius: 9,
  },

  rejectedText: {
    color: '#B91C1C',
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '600',
  },

  // Boş liste
  loader: {
    marginTop: 40,
  },

  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 90,
  },

  emptyIcon: {
    fontSize: 50,
    marginBottom: 18,
  },

  emptyText: {
    fontSize: 15,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 22,
  },
});