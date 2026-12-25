import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';

import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import ContactButton from '../components/ContactButton';

import { auth, db } from '../firebaseConfig';

// Satış veri modeli
type Sale = {
  id: string;
  listingId: string;
  title: string;
  price: string;

  buyerId: string;
  buyerEmail: string;

  sellerId: string;
  sellerEmail: string;

  buyerConfirmed: boolean;
  sellerConfirmed: boolean;

  status:
    | 'pending'
    | 'accepted'
    | 'completed'
    | 'rejected'
    | 'cancelled';

  createdAt?: {
    toMillis: () => number;
  } | null;
};

// Yapılabilecek işlemler
type Action =
  | 'accept'
  | 'reject'
  | 'withdraw'
  | 'cancel'
  | 'confirm';

// Sekmeler
const tabs = [
  'Gelen Talepler',
  'Taleplerim',
  'Devam Edenler',
  'Geçmiş',
];

// Durum etiketleri
const STATUS_INFO = {
  pending: {
    text: 'Beklemede',
    background: '#FEF3C7',
    color: '#92400E',
  },

  accepted: {
    text: 'Rezerve',
    background: '#DBEAFE',
    color: '#1D4ED8',
  },

  completed: {
    text: 'Tamamlandı',
    background: '#DCFCE7',
    color: '#15803D',
  },

  rejected: {
    text: 'Reddedildi',
    background: '#FEE2E2',
    color: '#B91C1C',
  },

  cancelled: {
    text: 'İptal Edildi',
    background: '#E2E8F0',
    color: '#475569',
  },
};

export default function MySalesScreen() {
  const uid = auth.currentUser?.uid;

  const [tab, setTab] = useState(0);

  const [buying, setBuying] =
    useState<Sale[]>([]);

  const [selling, setSelling] =
    useState<Sale[]>([]);

  const [buyLoading, setBuyLoading] =
    useState(true);

  const [sellLoading, setSellLoading] =
    useState(true);

  const [busy, setBusy] =
    useState<string | null>(null);

  const [error, setError] = useState('');

  // Firebase üzerinden satış kayıtlarını dinle
  useEffect(() => {
    if (!uid) {
      setBuyLoading(false);
      setSellLoading(false);
      return;
    }

    const sales = collection(db, 'saleRequests');

    // Kullanıcının gönderdiği satın alma talepleri
    const unsubscribeBuyer = onSnapshot(
      query(
        sales,
        where('buyerId', '==', uid)
      ),
      (snapshot) => {
        const items = snapshot.docs.map(
          (item) =>
            ({
              ...item.data(),
              id: item.id,
            }) as Sale
        );

        setBuying(items);
        setBuyLoading(false);
      },
      (error) => {
        console.log('Alış talepleri hatası:', error);

        setError(
          'Satın alma talepleri yüklenemedi.'
        );

        setBuyLoading(false);
      }
    );

    // Kullanıcının ilanlarına gelen talepler
    const unsubscribeSeller = onSnapshot(
      query(
        sales,
        where('sellerId', '==', uid)
      ),
      (snapshot) => {
        const items = snapshot.docs.map(
          (item) =>
            ({
              ...item.data(),
              id: item.id,
            }) as Sale
        );

        setSelling(items);
        setSellLoading(false);
      },
      (error) => {
        console.log('Satış talepleri hatası:', error);

        setError(
          'Satış talepleri yüklenemedi.'
        );

        setSellLoading(false);
      }
    );

    return () => {
      unsubscribeBuyer();
      unsubscribeSeller();
    };
  }, [uid]);

  // Alış ve satış kayıtlarını birleştir
  const allSales = [...buying, ...selling];

  // Sekmelere göre filtrele
  const filteredSales = allSales
    .filter((sale) => {
      // Gelen talepler
      if (tab === 0) {
        return (
          sale.sellerId === uid &&
          sale.status === 'pending'
        );
      }

      // Gönderdiğim talepler
      if (tab === 1) {
        return sale.buyerId === uid;
      }

      // Devam eden satışlar
      if (tab === 2) {
        return sale.status === 'accepted';
      }

      // Geçmiş
      return [
        'completed',
        'rejected',
        'cancelled',
      ].includes(sale.status);
    })
    .sort(
      (a, b) =>
        (b.createdAt?.toMillis() || 0) -
        (a.createdAt?.toMillis() || 0)
    );

  // Bekleyen talep sayısı
  const incomingCount = selling.filter(
    (item) => item.status === 'pending'
  ).length;

  // ==============================
  // SATIŞ İŞLEMLERİ
  // ==============================

  const processSale = async (
    saleId: string,
    action: Action
  ) => {
    const user = auth.currentUser;

    if (!user || busy) return;

    setBusy(saleId);

    try {
      const result = await runTransaction(
        db,
        async (transaction) => {
          const saleRef = doc(
            db,
            'saleRequests',
            saleId
          );

          const saleSnapshot =
            await transaction.get(saleRef);

          if (!saleSnapshot.exists()) {
            throw new Error(
              'Satış talebi bulunamadı.'
            );
          }

          const sale = saleSnapshot.data();

          const isBuyer =
            sale.buyerId === user.uid;

          const isSeller =
            sale.sellerId === user.uid;

          if (!isBuyer && !isSeller) {
            throw new Error(
              'Bu işlem için yetkiniz yok.'
            );
          }

          // ==============================
          // TALEBİ REDDET
          // ==============================

          if (action === 'reject') {
            if (
              !isSeller ||
              sale.status !== 'pending'
            ) {
              throw new Error(
                'Bu talep reddedilemez.'
              );
            }

            transaction.update(saleRef, {
              status: 'rejected',
              updatedAt: serverTimestamp(),
            });

            return 'rejected';
          }

          // ==============================
          // TALEBİ GERİ ÇEK
          // ==============================

          if (action === 'withdraw') {
            if (
              !isBuyer ||
              sale.status !== 'pending'
            ) {
              throw new Error(
                'Bu talep geri çekilemez.'
              );
            }

            transaction.update(saleRef, {
              status: 'cancelled',
              updatedAt: serverTimestamp(),
            });

            return 'withdrawn';
          }

          // İlgili ilanı getir
          const listingRef = doc(
            db,
            'listings',
            sale.listingId
          );

          const listingSnapshot =
            await transaction.get(listingRef);

          if (!listingSnapshot.exists()) {
            throw new Error(
              'İlan bulunamadı.'
            );
          }

          const listing = listingSnapshot.data();

          // İlan sahibi kontrolü
          if (listing.ownerId !== sale.sellerId) {
            throw new Error(
              'İlan sahibi bilgileri geçersiz.'
            );
          }

          // ==============================
          // SATIŞ TALEBİNİ KABUL ET
          // ==============================

          if (action === 'accept') {
            if (
              !isSeller ||
              sale.status !== 'pending'
            ) {
              throw new Error(
                'Bu talep kabul edilemez.'
              );
            }

            // Ürün hâlâ aktif mi?
            if (
              listing.availability !== 'active' ||
              listing.reservedTradeId !== null ||
              listing.reservedSaleId != null
            ) {
              throw new Error(
                'Ürün artık satışa uygun değil.'
              );
            }

            // Fiyat ve başlık değişmiş mi?
            if (
              listing.price !== sale.price ||
              listing.title !== sale.title
            ) {
              throw new Error(
                'İlan bilgileri değişmiş. Yeni talep gönderilmelidir.'
              );
            }

            // İlanı satış için rezerve et
            transaction.update(listingRef, {
              availability: 'saleReserved',
              reservedSaleId: saleId,
            });

            // Satış talebini kabul et
            transaction.update(saleRef, {
              status: 'accepted',
              updatedAt: serverTimestamp(),
            });

            return 'accepted';
          }

          // Rezervasyon kontrolü
          if (
            sale.status !== 'accepted' ||
            listing.availability !== 'saleReserved' ||
            listing.reservedSaleId !== saleId
          ) {
            throw new Error(
              'Satış rezervasyonu geçersiz.'
            );
          }

          // ==============================
          // SATIŞI İPTAL ET
          // ==============================

          if (action === 'cancel') {
            if (
              sale.buyerConfirmed ||
              sale.sellerConfirmed
            ) {
              throw new Error(
                'Onay süreci başladığı için satış iptal edilemez.'
              );
            }

            // Ürünü tekrar aktif yap
            transaction.update(listingRef, {
              availability: 'active',
              reservedSaleId: null,
            });

            // Satışı iptal et
            transaction.update(saleRef, {
              status: 'cancelled',
              updatedAt: serverTimestamp(),
            });

            return 'cancelled';
          }

          // ==============================
          // ÖDEME VE TESLİMAT ONAYI
          // ==============================

          if (action === 'confirm') {
            if (
              (isBuyer && sale.buyerConfirmed) ||
              (isSeller && sale.sellerConfirmed)
            ) {
              throw new Error(
                'Daha önce onay verdiniz.'
              );
            }

            const buyerConfirmed = isBuyer
              ? true
              : sale.buyerConfirmed === true;

            const sellerConfirmed = isSeller
              ? true
              : sale.sellerConfirmed === true;

            const completed =
              buyerConfirmed && sellerConfirmed;

            // İki taraf da onayladıysa ürünü satıldı yap
            if (completed) {
              transaction.update(listingRef, {
                availability: 'sold',
                reservedSaleId: null,
              });
            }

            transaction.update(saleRef, {
              buyerConfirmed,
              sellerConfirmed,

              status: completed
                ? 'completed'
                : 'accepted',

              updatedAt: serverTimestamp(),
            });

            return completed
              ? 'completed'
              : 'confirmed';
          }

          throw new Error('Geçersiz işlem.');
        }
      );

      // İşlem sonuçları
      switch (result) {
        case 'accepted':
          Alert.alert(
            'Talep Kabul Edildi',
            'Ürün satış için rezerve edildi.'
          );

          setTab(2);
          break;

        case 'rejected':
          Alert.alert(
            'Talep Reddedildi',
            'Satın alma talebi reddedildi.'
          );

          setTab(3);
          break;

        case 'withdrawn':
          Alert.alert(
            'Başarılı',
            'Satın alma talebiniz geri çekildi.'
          );
          break;

        case 'cancelled':
          Alert.alert(
            'Satış İptal Edildi',
            'Ürün yeniden satışa açıldı.'
          );

          setTab(3);
          break;

        case 'confirmed':
          Alert.alert(
            'Onay Kaydedildi',
            'Karşı tarafın onayı bekleniyor.'
          );
          break;

        case 'completed':
          Alert.alert(
            'Satış Tamamlandı',
            'Her iki taraf da işlemi onayladı. Ürün satıldı olarak işaretlendi.'
          );

          setTab(3);
          break;
      }
    } catch (error) {
      console.log('Satış işlemi hatası:', error);

      Alert.alert(
        'İşlem Başarısız',
        error instanceof Error
          ? error.message
          : 'Satış işlemi gerçekleştirilemedi.'
      );
    } finally {
      setBusy(null);
    }
  };

  // İşlem öncesi onay penceresi
  const handleAction = (
    sale: Sale,
    action: Action,
    title: string
  ) => {
    const messages = {
      accept:
        'Satın alma talebini kabul etmek istiyor musunuz? Ürün rezerve edilecektir.',

      reject:
        'Bu satın alma talebini reddetmek istediğinizden emin misiniz?',

      withdraw:
        'Satın alma talebinizi geri çekmek istiyor musunuz?',

      cancel:
        'Satış iptal edilecek ve ürün tekrar aktif hale gelecektir. Emin misiniz?',

      confirm:
        sale.buyerId === uid
          ? 'Ürünü teslim aldınız mı? Onayladıktan sonra tek taraflı iptal edemezsiniz.'
          : 'Ödemeyi aldınız mı? Onayladıktan sonra tek taraflı iptal edemezsiniz.',
    };

    Alert.alert(
      title,
      messages[action],
      [
        {
          text: 'Vazgeç',
          style: 'cancel',
        },
        {
          text: 'Onayla',

          style:
            action === 'cancel' ||
            action === 'withdraw' ||
            action === 'reject'
              ? 'destructive'
              : 'default',

          onPress: () =>
            processSale(sale.id, action),
        },
      ]
    );
  };

  // Ortak işlem butonu
  const actionButton = (
    sale: Sale,
    action: Action,
    title: string,
    danger = false
  ) => (
    <TouchableOpacity
      style={[
        styles.button,
        danger && styles.dangerButton,
        busy !== null && styles.disabledButton,
      ]}
      disabled={busy !== null}
      onPress={() =>
        handleAction(sale, action, title)
      }
    >
      <Text
        style={[
          styles.buttonText,
          danger && styles.dangerText,
        ]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );

  const emptyMessages = [
    'Bekleyen satın alma talebiniz yok.',
    'Henüz satın alma talebi göndermediniz.',
    'Devam eden satış işleminiz bulunmuyor.',
    'İşlem geçmişiniz bulunmuyor.',
  ];

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>
        Satışlarım
      </Text>

      {/* Sekmeler */}
      <View style={styles.tabs}>
        {tabs.map((title, index) => (
          <TouchableOpacity
            key={title}
            style={[
              styles.tab,
              tab === index && styles.selectedTab,
            ]}
            onPress={() => setTab(index)}
          >
            <Text
              style={[
                styles.tabText,
                tab === index && styles.selectedText,
              ]}
            >
              {index === 0 && incomingCount > 0
                ? `${title} (${incomingCount})`
                : title}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Yüklenme kontrolü */}
      {buyLoading || sellLoading ? (
        <ActivityIndicator
          size="large"
          color="#0C285A"
        />
      ) : error ? (
        <Text style={styles.empty}>
          {error}
        </Text>
      ) : (
        <FlatList
          data={filteredSales}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>
                🛍️
              </Text>

              <Text style={styles.empty}>
                {emptyMessages[tab]}
              </Text>
            </View>
          }

          renderItem={({ item }) => {
            const buyer = item.buyerId === uid;

            const myConfirmed = buyer
              ? item.buyerConfirmed
              : item.sellerConfirmed;

            const statusInfo = STATUS_INFO[item.status];

            return (
              <View style={styles.card}>

                {/* Kart başlığı */}
                <View style={styles.row}>
                  <Text style={styles.role}>
                    {buyer
                      ? 'Satın Alma Talebim'
                      : 'Satış Talebi'}
                  </Text>

                  <Text
                    style={[
                      styles.badge,
                      {
                        backgroundColor:
                          statusInfo.background,
                        color: statusInfo.color,
                      },
                    ]}
                  >
                    {statusInfo.text}
                  </Text>
                </View>

                {/* Ürün bilgileri */}
                <View style={styles.productBox}>
                  <Text style={styles.title}>
                    {item.title}
                  </Text>

                  <Text style={styles.price}>
                    {item.price}
                  </Text>
                </View>

                <Text style={styles.info}>
                  {buyer ? 'Satıcı' : 'Alıcı'}
                </Text>

                <Text style={styles.email}>
                  {buyer
                    ? item.sellerEmail
                    : item.buyerEmail}
                </Text>

                {item.createdAt && (
                  <Text style={styles.date}>
                    {new Date(
                      item.createdAt.toMillis()
                    ).toLocaleDateString('tr-TR')}
                  </Text>
                )}

                <View style={styles.divider} />

                {/* Gelen talepler */}
                {item.status === 'pending' &&
                  !buyer && (
                    <>
                      {actionButton(
                        item,
                        'accept',
                        'Kabul Et'
                      )}

                      {actionButton(
                        item,
                        'reject',
                        'Reddet',
                        true
                      )}
                    </>
                  )}

                {/* Gönderilen talepler */}
                {item.status === 'pending' &&
                  buyer && (
                    <>
                      <Text style={styles.waiting}>
                        Satıcının cevabı bekleniyor.
                      </Text>

                      {actionButton(
                        item,
                        'withdraw',
                        'Talebi Geri Çek',
                        true
                      )}
                    </>
                  )}

                {/* Devam eden satışlar */}
                {item.status === 'accepted' && (
                  <>
                    <Text style={styles.confirmTitle}>
                      İşlem Durumu
                    </Text>

                    <View style={styles.confirmRow}>
                      <Text style={styles.confirmLabel}>
                        Ürün teslimatı
                      </Text>

                      <Text
                        style={
                          item.buyerConfirmed
                            ? styles.confirmedText
                            : styles.pendingText
                        }
                      >
                        {item.buyerConfirmed
                          ? '✓ Onaylandı'
                          : 'Bekleniyor'}
                      </Text>
                    </View>

                    <View style={styles.confirmRow}>
                      <Text style={styles.confirmLabel}>
                        Ödeme
                      </Text>

                      <Text
                        style={
                          item.sellerConfirmed
                            ? styles.confirmedText
                            : styles.pendingText
                        }
                      >
                        {item.sellerConfirmed
                          ? '✓ Onaylandı'
                          : 'Bekleniyor'}
                      </Text>
                    </View>
                    <ContactButton
                      email={buyer ? item.sellerEmail : item.buyerEmail}
                    />
                    {/* Kullanıcı kendi işlemini onaylar */}
                    {!myConfirmed &&
                      actionButton(
                        item,
                        'confirm',
                        buyer
                          ? 'Ürünü Teslim Aldım'
                          : 'Ödemeyi Aldım'
                      )}

                    {myConfirmed && (
                      <Text style={styles.waiting}>
                        Karşı tarafın onayı bekleniyor.
                      </Text>
                    )}

                    {/* İki taraf da onay vermediyse iptal */}
                    {!item.buyerConfirmed &&
                      !item.sellerConfirmed &&
                      actionButton(
                        item,
                        'cancel',
                        'Satışı İptal Et',
                        true
                      )}
                  </>
                )}

                {/* Tamamlanan satışlar */}
                {item.status === 'completed' && (
                  <Text style={styles.success}>
                    ✓ Satış başarıyla tamamlandı.
                  </Text>
                )}

                {/* Reddedilen talepler */}
                {item.status === 'rejected' && (
                  <Text style={styles.rejected}>
                    {buyer
                      ? 'Satın alma talebiniz reddedildi.'
                      : 'Bu talebi reddettiniz.'}
                  </Text>
                )}

                {/* İptal edilen işlemler */}
                {item.status === 'cancelled' && (
                  <Text style={styles.cancelled}>
                    Bu işlem iptal edildi.
                  </Text>
                )}

                {busy === item.id && (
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

  heading: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0C285A',
    marginBottom: 22,
  },

  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 4,
    backgroundColor: '#E8EDF5',
    borderRadius: 12,
    marginBottom: 20,
  },

  tab: {
    width: '50%',
    paddingVertical: 13,
    alignItems: 'center',
    borderRadius: 9,
  },

  selectedTab: {
    backgroundColor: '#0C285A',
  },

  tabText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
  },

  selectedText: {
    color: '#FFFFFF',
  },

  listContent: {
    paddingBottom: 25,
  },

  card: {
    backgroundColor: '#FFFFFF',
    padding: 17,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 15,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },

  role: {
    color: '#0C285A',
    fontWeight: '700',
    fontSize: 16,
  },

  badge: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: '700',
  },

  productBox: {
    backgroundColor: '#F1F5F9',
    padding: 14,
    borderRadius: 10,
    marginTop: 16,
  },

  title: {
    color: '#0C285A',
    fontWeight: '700',
    fontSize: 17,
  },

  price: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F766E',
    marginTop: 7,
  },

  info: {
    color: '#64748B',
    marginTop: 16,
    fontSize: 12,
  },

  email: {
    color: '#334155',
    fontWeight: '600',
    marginTop: 5,
    fontSize: 13,
  },

  date: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 9,
  },

  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 15,
  },

  button: {
    backgroundColor: '#0C285A',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },

  dangerButton: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },

  dangerText: {
    color: '#DC2626',
  },

  disabledButton: {
    opacity: 0.5,
  },

  confirmTitle: {
    color: '#0C285A',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 14,
  },

  confirmRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },

  confirmLabel: {
    color: '#475569',
    fontSize: 13,
  },

  confirmedText: {
    color: '#15803D',
    fontSize: 13,
    fontWeight: '700',
  },

  pendingText: {
    color: '#B45309',
    fontSize: 13,
    fontWeight: '600',
  },

  waiting: {
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    padding: 12,
    borderRadius: 9,
    marginTop: 10,
    fontSize: 13,
    fontWeight: '600',
  },

  success: {
    color: '#15803D',
    backgroundColor: '#DCFCE7',
    padding: 13,
    borderRadius: 9,
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '700',
  },

  rejected: {
    color: '#B91C1C',
    backgroundColor: '#FEE2E2',
    padding: 13,
    borderRadius: 9,
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '600',
  },

  cancelled: {
    color: '#475569',
    backgroundColor: '#E2E8F0',
    padding: 13,
    borderRadius: 9,
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '600',
  },

  emptyContainer: {
    marginTop: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyIcon: {
    fontSize: 48,
  },

  empty: {
    textAlign: 'center',
    color: '#64748B',
    marginTop: 18,
    fontSize: 15,
  },
});