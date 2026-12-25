
import { router, useLocalSearchParams } from 'expo-router';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where
} from 'firebase/firestore';
import { useEffect, useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';

import { auth, db } from '../firebaseConfig';

type Listing = {
  id: string;
  title: string;
  price: string;
  category: string;
  condition: string;
  image: string | null;
  userEmail: string;
  ownerId: string;
  isTradeable: boolean;
  availability?: string;
  reservedTradeId?: string | null;
  isSold?: boolean;
};

export default function TradeScreen() {
  const { listingId } = useLocalSearchParams<{
    listingId: string;
  }>();

  const targetId = Array.isArray(listingId)
    ? listingId[0]
    : listingId;

  const currentUser = auth.currentUser;

  const [requestedListing, setRequestedListing] =
    useState<Listing | null>(null);

  const [myListings, setMyListings] = useState<Listing[]>([]);

  const [selectedListingId, setSelectedListingId] =
    useState('');

  const [message, setMessage] = useState('');

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // İstenen ilanı ve kullanıcının kendi ilanlarını getir
  useEffect(() => {
    if (!currentUser || !targetId) {
      setErrorMessage('Kullanıcı veya ilan bilgisi bulunamadı.');
      setLoading(false);
      return;
    }

    let requestedLoaded = false;
    let ownListingsLoaded = false;

    const finishLoading = () => {
      if (requestedLoaded && ownListingsLoaded) {
        setLoading(false);
      }
    };

    // Takas yapılmak istenen ilan
    const requestedRef = doc(db, 'listings', targetId);

    const unsubscribeRequested = onSnapshot(
      requestedRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          setErrorMessage('İstenen ilan artık mevcut değil.');
          setRequestedListing(null);
        } else {
          const data = {
            id: snapshot.id,
            ...snapshot.data()
          } as Listing;

          setRequestedListing(data);

          if (data.ownerId === currentUser.uid) {
            setErrorMessage('Kendi ilanınızla takas yapamazsınız.');
          } else if (
            !data.ownerId ||
            !data.userEmail ||
            !data.isTradeable ||
            data.availability !== 'active' ||
            data.isSold ||
            data.reservedTradeId
          ) {
            setErrorMessage(
              'Bu ilan şu anda takas için uygun değil.'
            );
          } else {
            setErrorMessage('');
          }
        }

        requestedLoaded = true;
        finishLoading();
      },
      (error) => {
        console.log('İstenen ilan yüklenemedi:', error);
        setErrorMessage('İlan bilgileri yüklenemedi.');
        requestedLoaded = true;
        setLoading(false);
      }
    );

    // Kullanıcının kendi ilanları
    const ownListingsQuery = query(
      collection(db, 'listings'),
      where('ownerId', '==', currentUser.uid)
    );

    const unsubscribeOwnListings = onSnapshot(
      ownListingsQuery,
      (snapshot) => {
        const items: Listing[] = [];

        snapshot.forEach((document) => {
          const data = {
            id: document.id,
            ...document.data()
          } as Listing;

          // Yalnızca takasa uygun kendi ilanları
          if (
            data.isTradeable === true &&
            data.availability === 'active' &&
            data.reservedTradeId == null &&
            !data.isSold
          ) {
            items.push(data);
          }
        });

        setMyListings(items);

        // Seçili ilan artık uygun değilse seçimi kaldır
        setSelectedListingId((previous) =>
          items.some((item) => item.id === previous)
            ? previous
            : ''
        );

        ownListingsLoaded = true;
        finishLoading();
      },
      (error) => {
        console.log('Kendi ilanlarım yüklenemedi:', error);
        setErrorMessage(
          'Kendi ilanlarınız yüklenirken bir sorun oluştu.'
        );
        ownListingsLoaded = true;
        setLoading(false);
      }
    );

    return () => {
      unsubscribeRequested();
      unsubscribeOwnListings();
    };
  }, [targetId, currentUser?.uid]);

  // Takas teklifini gönder
  const handleSendOffer = async () => {
    if (!currentUser || !requestedListing) {
      Alert.alert('Hata', 'Kullanıcı bilgisi bulunamadı.');
      return;
    }

    if (!selectedListingId) {
      Alert.alert(
        'Ürün Seçilmedi',
        'Lütfen takas etmek istediğiniz ilanı seçin.'
      );
      return;
    }

    const offeredListing = myListings.find(
      (item) => item.id === selectedListingId
    );

    if (!offeredListing) {
      Alert.alert(
        'Hata',
        'Seçtiğiniz ilan artık takas için uygun değil.'
      );
      return;
    }

    if (
      requestedListing.ownerId === currentUser.uid ||
      requestedListing.availability !== 'active' ||
      !requestedListing.isTradeable ||
      requestedListing.isSold ||
      requestedListing.reservedTradeId
    ) {
      Alert.alert(
        'Takas yapılamıyor',
        'İstenen ilan artık takasa uygun değil.'
      );
      return;
    }

    if (
      offeredListing.ownerId !== currentUser.uid ||
      offeredListing.availability !== 'active' ||
      !offeredListing.isTradeable
    ) {
      Alert.alert(
        'Takas yapılamıyor',
        'Teklif ettiğiniz ilan artık uygun değil.'
      );
      return;
    }

    setSending(true);

    try {
      await addDoc(collection(db, 'tradeOffers'), {
        senderId: currentUser.uid,
        senderEmail: currentUser.email,

        receiverId: requestedListing.ownerId,
        receiverEmail: requestedListing.userEmail,

        offeredListingId: offeredListing.id,
        requestedListingId: requestedListing.id,

        message: message.trim(),

        status: 'pending',

        senderConfirmed: false,
        receiverConfirmed: false,

        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      Alert.alert(
        'Başarılı',
        'Takas teklifiniz karşı tarafa gönderildi.',
        [
          {
            text: 'Tamam',
            onPress: () => router.back()
          }
        ]
      );

    } catch (error) {
      console.log('Takas teklifi gönderme hatası:', error);

      Alert.alert(
        'Hata',
        'Teklif gönderilemedi. Firebase güvenlik kurallarını kontrol etmeliyiz.'
      );

    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0056b3" />
        <Text style={styles.loadingText}>
          İlanlar yükleniyor...
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      keyboardShouldPersistTaps="handled"
    >
      {/* Başlık */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>← Geri</Text>
        </TouchableOpacity>

        <Text style={styles.headerTitle}>
          Takas Teklifi
        </Text>

        <View style={{ width: 45 }} />
      </View>

      {errorMessage ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>
            {errorMessage}
          </Text>
        </View>
      ) : (
        <>
          {/* İstenen Ürün */}
          <Text style={styles.sectionTitle}>
            Takas Yapmak İstediğiniz Ürün
          </Text>

          {requestedListing && (
            <View style={styles.productCard}>
              {requestedListing.image && (
                <Image
                  source={{ uri: requestedListing.image }}
                  style={styles.productImage}
                />
              )}

              <View style={styles.productInfo}>
                <Text style={styles.productTitle}>
                  {requestedListing.title}
                </Text>

                <Text style={styles.productPrice}>
                  {requestedListing.price}
                </Text>

                <Text style={styles.productDetail}>
                  {requestedListing.category}
                </Text>

                <Text style={styles.productDetail}>
                  {requestedListing.condition}
                </Text>

                <Text style={styles.ownerText}>
                  İlan sahibi: {requestedListing.userEmail}
                </Text>
              </View>
            </View>
          )}

          {/* Kendi Ürününü Seç */}
          <Text style={styles.sectionTitle}>
            Takas Etmek İstediğiniz Kendi Ürününüz
          </Text>

          <Text style={styles.description}>
            Yalnızca takasa açık ve aktif ilanlarınız burada görünür.
          </Text>

          {myListings.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>
                Takasa açık ilanınız bulunmuyor.
              </Text>

              <Text style={styles.emptyText}>
                Önce kendi ilanlarınızdan birini takasa açık olarak yayınlamalısınız.
              </Text>

              <TouchableOpacity
                style={styles.createButton}
                onPress={() => router.push('/create')}
              >
                <Text style={styles.createButtonText}>
                  Yeni İlan Oluştur
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            myListings.map((item) => {
              const isSelected =
                selectedListingId === item.id;

              return (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.selectCard,
                    isSelected && styles.selectedCard
                  ]}
                  onPress={() => setSelectedListingId(item.id)}
                  activeOpacity={0.8}
                >
                  <View style={styles.selectionCircle}>
                    {isSelected && (
                      <View style={styles.selectionInner} />
                    )}
                  </View>

                  {item.image && (
                    <Image
                      source={{ uri: item.image }}
                      style={styles.smallImage}
                    />
                  )}

                  <View style={styles.selectInfo}>
                    <Text style={styles.productTitle}>
                      {item.title}
                    </Text>

                    <Text style={styles.productPrice}>
                      {item.price}
                    </Text>

                    <Text style={styles.productDetail}>
                      {item.condition}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })
          )}

          {/* Mesaj */}
          <Text style={styles.sectionTitle}>
            Teklif Mesajı
          </Text>

          <Text style={styles.description}>
            Karşı tarafa teklifinizle ilgili bir mesaj bırakabilirsiniz.
          </Text>

          <TextInput
            style={styles.messageInput}
            placeholder="Merhaba, ürününüzü kendi ürünümle takas etmek isterim..."
            placeholderTextColor="#999"
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            value={message}
            onChangeText={setMessage}
            maxLength={500}
          />

          <Text style={styles.characterCount}>
            {message.length}/500
          </Text>

          {/* Teklif Gönder */}
          <TouchableOpacity
            style={[
              styles.submitButton,
              (!selectedListingId || sending) &&
                styles.disabledButton
            ]}
            onPress={handleSendOffer}
            disabled={!selectedListingId || sending}
          >
            {sending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitButtonText}>
                Takas Teklifini Gönder
              </Text>
            )}
          </TouchableOpacity>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa'
  },

  contentContainer: {
    padding: 20,
    paddingTop: 55,
    paddingBottom: 40
  },

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8f9fa'
  },

  loadingText: {
    marginTop: 12,
    color: '#64748b',
    fontSize: 14
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 25
  },

  backButton: {
    paddingVertical: 6,
    paddingHorizontal: 5
  },

  backButtonText: {
    color: '#0056b3',
    fontWeight: '600',
    fontSize: 15
  },

  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1e293b'
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1e293b',
    marginTop: 20,
    marginBottom: 10
  },

  description: {
    fontSize: 13,
    color: '#64748b',
    marginBottom: 12,
    lineHeight: 19
  },

  productCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    gap: 12
  },

  productImage: {
    width: 105,
    height: 125,
    resizeMode: 'contain',
    backgroundColor: '#f1f5f9',
    borderRadius: 8
  },

  productInfo: {
    flex: 1,
    justifyContent: 'center',
    gap: 5
  },

  productTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1e293b'
  },

  productPrice: {
    color: '#16a34a',
    fontSize: 15,
    fontWeight: 'bold'
  },

  productDetail: {
    color: '#64748b',
    fontSize: 12
  },

  ownerText: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 3
  },

  selectCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10
  },

  selectedCard: {
    borderWidth: 2,
    borderColor: '#0056b3',
    backgroundColor: '#eff6ff'
  },

  selectionCircle: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#0056b3',
    justifyContent: 'center',
    alignItems: 'center'
  },

  selectionInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#0056b3'
  },

  smallImage: {
    width: 75,
    height: 80,
    resizeMode: 'contain',
    backgroundColor: '#f1f5f9',
    borderRadius: 6
  },

  selectInfo: {
    flex: 1,
    gap: 5
  },

  messageInput: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    padding: 12,
    minHeight: 110,
    fontSize: 14,
    color: '#1e293b'
  },

  characterCount: {
    textAlign: 'right',
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 5
  },

  submitButton: {
    backgroundColor: '#28a745',
    padding: 16,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 25
  },

  disabledButton: {
    opacity: 0.5
  },

  submitButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15
  },

  emptyBox: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 20,
    alignItems: 'center'
  },

  emptyTitle: {
    color: '#1e293b',
    fontSize: 15,
    fontWeight: 'bold',
    textAlign: 'center'
  },

  emptyText: {
    color: '#64748b',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 19
  },

  createButton: {
    backgroundColor: '#0056b3',
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 7,
    marginTop: 15
  },

  createButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 13
  },

  errorBox: {
    backgroundColor: '#fee2e2',
    padding: 15,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#fecaca'
  },

  errorText: {
    color: '#b91c1c',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21
  }
});
