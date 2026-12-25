import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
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
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { auth, db } from '../firebaseConfig';

const CATEGORIES = [
  'Tümü',
  'Kitap / Ders Notu',
  'Elektronik',
  'Kırtasiye',
  'Diğer',
];

type Listing = {
  id: string;
  title: string;
  price: string;
  category: string;
  condition: string;
  isTradeable: boolean;
  image: string | null;
  userEmail: string;
  ownerId?: string;
  availability?: string;
  reservedTradeId?: string | null;
  reservedSaleId?: string | null;
};

export default function HomeScreen() {
  const [listings, setListings] =
    useState<Listing[]>([]);

  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] =
    useState('');

  const [selectedCategory, setSelectedCategory] =
    useState('Tümü');

  const [showSuggestions, setShowSuggestions] =
    useState(false);

  const [selectedImage, setSelectedImage] =
    useState<string | null>(null);

  const [processingId, setProcessingId] =
    useState<string | null>(null);

  const [errorMessage, setErrorMessage] =
    useState('');

  const currentUser = auth.currentUser;

  // İlanları gerçek zamanlı getir
  useEffect(() => {
    const q = query(
      collection(db, 'listings'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map(
          (document) =>
            ({
              ...document.data(),
              id: document.id,
            }) as Listing
        );

        setListings(items);
        setLoading(false);
        setErrorMessage('');
      },
      (error) => {
        console.log('İlan yükleme hatası:', error);

        setErrorMessage(
          'İlanlar yüklenirken bir hata oluştu.'
        );

        setLoading(false);
      }
    );

    return unsubscribe;
  }, []);

  // Ürün durumlarını belirle
  const getListingStatus = (status?: string) => {
    switch (status) {
      case 'reserved':
        return 'Takasa Rezerve';

      case 'saleReserved':
        return 'Satışa Rezerve';

      case 'sold':
        return 'Satıldı';

      case 'traded':
        return 'Takas Edildi';

      default:
        return '';
    }
  };

  // İlan silme
  const handleDeleteListing = (item: Listing) => {
    const user = auth.currentUser;

    if (!user) return;

    const isOwner = item.ownerId
      ? item.ownerId === user.uid
      : item.userEmail === user.email;

    if (!isOwner) return;

    Alert.alert(
      'İlanı Sil',
      'Bu ilanı silmek istediğinizden emin misiniz?',
      [
        {
          text: 'Vazgeç',
          style: 'cancel',
        },
        {
          text: 'Sil',
          style: 'destructive',

          onPress: async () => {
            try {
              await deleteDoc(
                doc(db, 'listings', item.id)
              );

              Alert.alert(
                'Başarılı',
                'İlanınız silindi.'
              );
            } catch (error) {
              console.log('Silme hatası:', error);

              Alert.alert(
                'Hata',
                'İlan silinemedi.'
              );
            }
          },
        },
      ]
    );
  };

  // Takas teklif sayfasına yönlendir
  const handleTrade = (item: Listing) => {
    router.push({
      pathname: '/trade',
      params: {
        listingId: item.id,
      },
    });
  };

  // Satın alma talebi gönder
  const sendPurchaseRequest = async (
    item: Listing
  ) => {
    const user = auth.currentUser;

    if (!user?.email || processingId) return;

    const buyerEmail = user.email;

    if (!item.ownerId) {
      Alert.alert(
        'Uyarı',
        'Bu ilanın sahiplik bilgisi eksik.'
      );
      return;
    }

    if (item.ownerId === user.uid) {
      Alert.alert(
        'Uyarı',
        'Kendi ürününüzü satın alamazsınız.'
      );
      return;
    }

    setProcessingId(item.id);

    try {
      // Aynı ürüne gönderilmiş bekleyen talep var mı?
      const previousRequests = await getDocs(
        query(
          collection(db, 'saleRequests'),
          where('buyerId', '==', user.uid)
        )
      );

      const alreadyRequested = previousRequests.docs.some(
        (document) => {
          const data = document.data();

          return (
            data.listingId === item.id &&
            (
              data.status === 'pending' ||
              data.status === 'accepted'
            )
          );
        }
      );

      if (alreadyRequested) {
        Alert.alert(
          'Mevcut Talep',
          'Bu ürün için zaten bir satın alma talebiniz bulunuyor.'
        );
        return;
      }

      const listingRef = doc(
        db,
        'listings',
        item.id
      );

      const requestRef = doc(
        collection(db, 'saleRequests')
      );

      await runTransaction(
        db,
        async (transaction) => {
          const snapshot =
            await transaction.get(listingRef);

          if (!snapshot.exists()) {
            throw new Error('İlan bulunamadı.');
          }

          const listing = snapshot.data();

          if (
            listing.availability !== 'active' ||
            listing.reservedTradeId !== null ||
            listing.reservedSaleId != null
          ) {
            throw new Error(
              'Ürün artık satın almaya uygun değil.'
            );
          }

          if (
            listing.ownerId !== item.ownerId ||
            listing.ownerId === user.uid
          ) {
            throw new Error(
              'İlan sahibi bilgileri geçersiz.'
            );
          }

          if (
            listing.title !== item.title ||
            listing.price !== item.price
          ) {
            throw new Error(
              'İlan bilgileri değişti. Lütfen tekrar kontrol edin.'
            );
          }

          transaction.set(requestRef, {
            listingId: item.id,

            title: listing.title,
            price: listing.price,

            buyerId: user.uid,
            buyerEmail,

            sellerId: listing.ownerId,
            sellerEmail: listing.userEmail,

            status: 'pending',

            buyerConfirmed: false,
            sellerConfirmed: false,

            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      );

      Alert.alert(
        'Talep Gönderildi',
        'Satın alma talebiniz satıcıya iletildi.',
        [
          {
            text: 'Tamam',
          },
          {
            text: 'Satışlarım',
            onPress: () =>
              router.navigate('/my-sales'),
          },
        ]
      );
    } catch (error) {
      console.log(
        'Satın alma talebi hatası:',
        error
      );

      Alert.alert(
        'İşlem Başarısız',
        error instanceof Error
          ? error.message
          : 'Satın alma talebi gönderilemedi.'
      );
    } finally {
      setProcessingId(null);
    }
  };

  // Satın alma öncesi onay
  const handlePurchase = (item: Listing) => {
    Alert.alert(
      'Satın Alma Talebi',
      `${item.title}\n\nFiyat: ${item.price}\n\nSatıcıya satın alma talebi göndermek istiyor musunuz?\n\nÖdeme teslimat sırasında gerçekleştirilecektir.`,
      [
        {
          text: 'Vazgeç',
          style: 'cancel',
        },
        {
          text: 'Talep Gönder',
          onPress: () =>
            sendPurchaseRequest(item),
        },
      ]
    );
  };

  // Arama ve kategori filtreleme
  const normalizedSearch = searchQuery
    .trim()
    .toLocaleLowerCase('tr-TR');

  const filteredListings = listings.filter((item) => {
    const matchesSearch = item.title
      ?.toLocaleLowerCase('tr-TR')
      .includes(normalizedSearch);

    const matchesCategory =
      selectedCategory === 'Tümü' ||
      item.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  // Otomatik tamamlama
  const uniqueTitles = Array.from(
    new Set(listings.map((item) => item.title))
  );

  const suggestions = uniqueTitles
    .filter(
      (title) =>
        title &&
        title
          .toLocaleLowerCase('tr-TR')
          .includes(normalizedSearch) &&
        title.toLocaleLowerCase('tr-TR') !==
          normalizedSearch
    )
    .slice(0, 5);

  return (
    <View style={styles.container}>

      {/* Üst başlık */}
      <View style={styles.header}>
        <Image
          source={require('../../assets/images/campusswap-logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />

        <View style={styles.headerContent}>
          <Text style={styles.title}>
            CampusSwap
          </Text>

          <Text style={styles.subtitle}>
            Kampüsün pazar yeri
          </Text>
        </View>

        <TouchableOpacity
          style={styles.profileButton}
          onPress={() =>
            router.navigate('/profile')
          }
        >
          <Ionicons
            name="person-outline"
            size={22}
            color="#0C285A"
          />
        </TouchableOpacity>
      </View>

      {/* Arama çubuğu */}
      <View style={styles.searchContainer}>
        <View style={styles.searchBar}>
          <Ionicons
            name="search-outline"
            size={22}
            color="#64748B"
          />

          <TextInput
            style={styles.searchInput}
            placeholder="Ürün, kitap veya ders notu ara..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={(text) => {
              setSearchQuery(text);
              setShowSuggestions(true);
            }}
            onFocus={() =>
              setShowSuggestions(true)
            }
            onSubmitEditing={() =>
              setShowSuggestions(false)
            }
          />

          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setSearchQuery('');
                setShowSuggestions(false);
              }}
            >
              <Ionicons
                name="close-circle"
                size={21}
                color="#94A3B8"
              />
            </TouchableOpacity>
          )}
        </View>

        {/* Arama önerileri */}
        {showSuggestions &&
          normalizedSearch.length > 0 &&
          suggestions.length > 0 && (
            <View style={styles.suggestions}>
              {suggestions.map((title) => (
                <TouchableOpacity
                  key={title}
                  style={styles.suggestionItem}
                  onPress={() => {
                    setSearchQuery(title);
                    setShowSuggestions(false);
                  }}
                >
                  <Ionicons
                    name="search-outline"
                    size={17}
                    color="#64748B"
                  />

                  <Text style={styles.suggestionText}>
                    {title}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
      </View>

      {/* Kategoriler */}
      <View style={styles.categoryContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.categoryList}
        >
          {CATEGORIES.map((category) => (
            <TouchableOpacity
              key={category}
              style={[
                styles.categoryButton,
                selectedCategory === category &&
                  styles.selectedCategory,
              ]}
              onPress={() => {
                setSelectedCategory(category);
                setShowSuggestions(false);
              }}
            >
              <Text
                style={[
                  styles.categoryText,
                  selectedCategory === category &&
                    styles.selectedCategoryText,
                ]}
              >
                {category}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* İlan başlığı */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          {normalizedSearch
            ? 'Arama Sonuçları'
            : 'İlanlar'}
        </Text>

        <Text style={styles.listingCount}>
          {filteredListings.length} ilan
        </Text>
      </View>

      {/* İlan listesi */}
      {loading ? (
        <ActivityIndicator
          color="#0C285A"
          size="large"
          style={styles.loader}
        />
      ) : errorMessage ? (
        <Text style={styles.emptyText}>
          {errorMessage}
        </Text>
      ) : (
        <FlatList
          data={filteredListings}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={() =>
            setShowSuggestions(false)
          }
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons
                name="search-outline"
                size={48}
                color="#94A3B8"
              />

              <Text style={styles.emptyText}>
                Aradığınız kriterlere uygun ilan bulunamadı.
              </Text>
            </View>
          }

          renderItem={({ item }) => {
            const isOwner = item.ownerId
              ? item.ownerId === currentUser?.uid
              : item.userEmail === currentUser?.email;

            const status =
              item.availability ?? 'active';

            const isActive = status === 'active';

            const isReserved =
              status === 'reserved' ||
              status === 'saleReserved';

            const statusLabel =
              getListingStatus(status);

            return (
              <View
                style={[
                  styles.card,
                  !isActive && styles.inactiveCard,
                ]}
              >
                {/* İlan fotoğrafı */}
                {item.image ? (
                  <TouchableOpacity
                    activeOpacity={0.9}
                    onPress={() =>
                      setSelectedImage(item.image)
                    }
                  >
                    <Image
                      source={{ uri: item.image }}
                      style={styles.cardImage}
                      resizeMode="contain"
                    />
                  </TouchableOpacity>
                ) : (
                  <View style={styles.placeholder}>
                    <Ionicons
                      name="image-outline"
                      size={42}
                      color="#94A3B8"
                    />

                    <Text style={styles.placeholderText}>
                      Fotoğraf eklenmemiş
                    </Text>
                  </View>
                )}

                <View style={styles.cardContent}>

                  {/* Ürün etiketleri */}
                  <View style={styles.badgeRow}>
                    <Text style={styles.categoryBadge}>
                      {item.category}
                    </Text>

                    {item.condition && (
                      <Text style={styles.conditionBadge}>
                        {item.condition}
                      </Text>
                    )}

                    {item.isTradeable && isActive && (
                      <Text style={styles.tradeBadge}>
                        Takasa Açık
                      </Text>
                    )}

                    {statusLabel !== '' && (
                      <Text
                        style={
                          isReserved
                            ? styles.reservedBadge
                            : styles.completedBadge
                        }
                      >
                        {statusLabel}
                      </Text>
                    )}
                  </View>

                  {/* Ürün başlığı ve fiyat */}
                  <View style={styles.productRow}>
                    <Text style={styles.cardTitle}>
                      {item.title}
                    </Text>

                    <Text
                      style={[
                        styles.price,
                        (
                          status === 'sold' ||
                          status === 'traded'
                        ) && styles.oldPrice,
                      ]}
                    >
                      {item.price}
                    </Text>
                  </View>

                  {/* İlan sahibi */}
                  <View style={styles.ownerRow}>
                    <Ionicons
                      name="person-circle-outline"
                      size={19}
                      color="#64748B"
                    />

                    <Text
                      style={styles.ownerText}
                      numberOfLines={1}
                    >
                      {isOwner
                        ? 'Size ait ilan'
                        : item.userEmail}
                    </Text>
                  </View>

                  {/* İlan sahibi işlemleri */}
                  {isOwner && isActive && (
                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        style={styles.editButton}
                        onPress={() =>
                          router.push({
                            pathname: '/edit',
                            params: {
                              id: item.id,
                            },
                          })
                        }
                      >
                        <Ionicons
                          name="create-outline"
                          size={18}
                          color="#0C285A"
                        />

                        <Text style={styles.editText}>
                          Düzenle
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.deleteButton}
                        onPress={() =>
                          handleDeleteListing(item)
                        }
                      >
                        <Ionicons
                          name="trash-outline"
                          size={18}
                          color="#DC2626"
                        />

                        <Text style={styles.deleteText}>
                          Sil
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Diğer kullanıcıların işlemleri */}
                  {!isOwner &&
                    isActive &&
                    item.ownerId && (
                      <View style={styles.actionRow}>
                        {item.isTradeable && (
                          <TouchableOpacity
                            style={styles.tradeButton}
                            onPress={() =>
                              handleTrade(item)
                            }
                          >
                            <Ionicons
                              name="swap-horizontal"
                              size={20}
                              color="#0F766E"
                            />

                            <Text style={styles.tradeText}>
                              Takas Et
                            </Text>
                          </TouchableOpacity>
                        )}

                        <TouchableOpacity
                          style={[
                            styles.buyButton,
                            processingId !== null && {
                              opacity: 0.6,
                            },
                          ]}
                          disabled={processingId !== null}
                          onPress={() =>
                            handlePurchase(item)
                          }
                        >
                          {processingId === item.id ? (
                            <ActivityIndicator
                              color="#FFFFFF"
                            />
                          ) : (
                            <>
                              <Ionicons
                                name="bag-handle-outline"
                                size={19}
                                color="#FFFFFF"
                              />

                              <Text style={styles.buyText}>
                                Satın Al
                              </Text>
                            </>
                          )}
                        </TouchableOpacity>
                      </View>
                    )}

                  {!isOwner &&
                    isActive &&
                    !item.ownerId && (
                      <Text style={styles.legacyText}>
                        Bu ilan henüz satış ve takas
                        sistemine uygun değil.
                      </Text>
                    )}
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Fotoğraf büyütme */}
      <Modal
        visible={selectedImage !== null}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setSelectedImage(null)
        }
      >
        <TouchableOpacity
          style={styles.modalBackground}
          activeOpacity={1}
          onPress={() => setSelectedImage(null)}
        >
          {selectedImage && (
            <Image
              source={{ uri: selectedImage }}
              style={styles.fullImage}
              resizeMode="contain"
            />
          )}

          <View style={styles.closeButton}>
            <Ionicons
              name="close"
              size={28}
              color="#FFFFFF"
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 18,
    paddingTop: 58,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 22,
  },

  logo: {
    width: 52,
    height: 52,
    borderRadius: 14,
  },

  headerContent: {
    flex: 1,
  },

  title: {
    color: '#0C285A',
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.6,
  },

  subtitle: {
    color: '#64748B',
    fontSize: 13,
    marginTop: 3,
  },

  profileButton: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: '#E8EDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },

  searchContainer: {
    position: 'relative',
    zIndex: 10,
    marginBottom: 16,
  },

  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },

  searchInput: {
    flex: 1,
    color: '#1E293B',
    fontSize: 14,
    paddingVertical: 10,
  },

  suggestions: {
    position: 'absolute',
    top: 56,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 6,
    zIndex: 20,
  },

  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },

  suggestionText: {
    fontSize: 14,
    color: '#334155',
    flex: 1,
  },

  categoryContainer: {
    height: 40,
    marginBottom: 18,
  },

  categoryList: {
    gap: 8,
    alignItems: 'center',
  },

  categoryButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#E8EDF5',
  },

  selectedCategory: {
    backgroundColor: '#0C285A',
  },

  categoryText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '600',
  },

  selectedCategoryText: {
    color: '#FFFFFF',
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },

  sectionTitle: {
    color: '#0C285A',
    fontSize: 20,
    fontWeight: '800',
  },

  listingCount: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
  },

  listContent: {
    paddingBottom: 25,
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },

  inactiveCard: {
    opacity: 0.8,
  },

  cardImage: {
    width: '100%',
    height: 225,
    backgroundColor: '#F1F5F9',
  },

  placeholder: {
    height: 135,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    gap: 8,
  },

  placeholderText: {
    color: '#64748B',
    fontSize: 12,
  },

  cardContent: {
    padding: 15,
  },

  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 13,
  },

  categoryBadge: {
    backgroundColor: '#E8EDF5',
    color: '#0C285A',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    fontSize: 11,
    fontWeight: '600',
  },

  conditionBadge: {
    backgroundColor: '#FEF3C7',
    color: '#92400E',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    fontSize: 11,
    fontWeight: '600',
  },

  tradeBadge: {
    backgroundColor: '#CCFBF1',
    color: '#0F766E',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    fontSize: 11,
    fontWeight: '700',
  },

  reservedBadge: {
    backgroundColor: '#FFEDD5',
    color: '#C2410C',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    fontSize: 11,
    fontWeight: '700',
  },

  completedBadge: {
    backgroundColor: '#FEE2E2',
    color: '#B91C1C',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    fontSize: 11,
    fontWeight: '700',
  },

  productRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },

  cardTitle: {
    flex: 1,
    color: '#1E293B',
    fontSize: 17,
    fontWeight: '700',
  },

  price: {
    color: '#0F766E',
    fontSize: 17,
    fontWeight: '800',
  },

  oldPrice: {
    textDecorationLine: 'line-through',
    color: '#64748B',
  },

  ownerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 13,
  },

  ownerText: {
    flex: 1,
    fontSize: 12,
    color: '#64748B',
  },

  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 17,
  },

  buyButton: {
    flex: 1,
    backgroundColor: '#0C285A',
    paddingVertical: 13,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
  },

  buyText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },

  tradeButton: {
    flex: 1,
    backgroundColor: '#ECFDF5',
    borderColor: '#99F6E4',
    borderWidth: 1,
    paddingVertical: 13,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  tradeText: {
    color: '#0F766E',
    fontSize: 14,
    fontWeight: '700',
  },

  editButton: {
    flex: 1,
    backgroundColor: '#EFF6FF',
    paddingVertical: 12,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },

  editText: {
    color: '#0C285A',
    fontWeight: '700',
    fontSize: 14,
  },

  deleteButton: {
    flex: 1,
    backgroundColor: '#FEF2F2',
    paddingVertical: 12,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },

  deleteText: {
    color: '#DC2626',
    fontWeight: '700',
    fontSize: 14,
  },

  legacyText: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 12,
  },

  emptyContainer: {
    marginTop: 60,
    justifyContent: 'center',
    alignItems: 'center',
  },

  emptyText: {
    textAlign: 'center',
    color: '#64748B',
    marginTop: 15,
    fontSize: 14,
  },

  loader: {
    marginTop: 50,
  },

  modalBackground: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  fullImage: {
    width: '100%',
    height: '85%',
  },

  closeButton: {
    position: 'absolute',
    top: 65,
    right: 22,
    backgroundColor: 'rgba(255,255,255,0.15)',
    padding: 10,
    borderRadius: 30,
  },
});