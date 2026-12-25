import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { signOut } from 'firebase/auth';

import {
    collection,
    onSnapshot,
    query,
    where,
} from 'firebase/firestore';

import { useEffect, useState } from 'react';

import {
    ActivityIndicator,
    Alert,
    Image,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';

import { auth, db } from '../firebaseConfig';

// İlan veri modeli
type Listing = {
  id: string;
  title: string;
  price: string;
  image: string | null;
  availability: string;
};

export default function ProfileScreen() {
  const user = auth.currentUser;

  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Kullanıcıya ait ilanları getir
  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'listings'),
      where('ownerId', '==', user.uid)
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
      },
      (error) => {
        console.log('Profil hatası:', error);

        setError('İlanlarınız yüklenemedi.');
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [user]);

  // İlan istatistikleri
  const activeCount = listings.filter(
    (item) => item.availability === 'active'
  ).length;

  const soldCount = listings.filter(
    (item) => item.availability === 'sold'
  ).length;

  const tradedCount = listings.filter(
    (item) => item.availability === 'traded'
  ).length;

  // Hesaptan çıkış işlemi
  const handleLogout = () => {
    Alert.alert(
      'Çıkış Yap',
      'Hesabınızdan çıkış yapmak istiyor musunuz?',
      [
        {
          text: 'Vazgeç',
          style: 'cancel',
        },
        {
          text: 'Çıkış Yap',
          style: 'destructive',

          onPress: async () => {
            try {
              await signOut(auth);

              if (router.canDismiss()) {
                router.dismissAll();
              }

              router.replace('/');
            } catch (error) {
              console.log('Çıkış hatası:', error);

              Alert.alert(
                'Hata',
                'Çıkış yapılamadı.'
              );
            }
          },
        },
      ]
    );
  };

  // İlan durumlarını Türkçeye çevir
  const getStatus = (status: string) => {
    switch (status) {
      case 'active':
        return 'Aktif';

      case 'reserved':
        return 'Takasa Rezerve';

      case 'saleReserved':
        return 'Satışa Rezerve';

      case 'sold':
        return 'Satıldı';

      case 'traded':
        return 'Takas Edildi';

      default:
        return 'Bilinmiyor';
    }
  };

  // İlan durumuna göre renk belirle
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return '#15803D';

      case 'reserved':
      case 'saleReserved':
        return '#B45309';

      case 'sold':
        return '#DC2626';

      case 'traded':
        return '#0C285A';

      default:
        return '#64748B';
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Sayfa başlığı */}
      <Text style={styles.heading}>
        Profilim
      </Text>

      {/* Kullanıcı bilgileri */}
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Ionicons
            name="person"
            size={34}
            color="#0C285A"
          />
        </View>

        <Text style={styles.userName}>
          {user?.displayName ||
            user?.email?.split('@')[0] ||
            'Kullanıcı'}
        </Text>

        <Text style={styles.email}>
          {user?.email}
        </Text>

        <View style={styles.universityRow}>
          <Ionicons
            name="school-outline"
            size={17}
            color="#99F6E4"
          />

          <Text style={styles.university}>
            Afyon Kocatepe Üniversitesi
          </Text>
        </View>
      </View>

      {/* İlan istatistikleri */}
      <View style={styles.statistics}>

        <View style={styles.statCard}>
          <Text style={styles.statNumber}>
            {activeCount}
          </Text>

          <Text style={styles.statLabel}>
            Aktif İlan
          </Text>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.statNumber}>
            {soldCount}
          </Text>

          <Text style={styles.statLabel}>
            Satılan
          </Text>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.statNumber}>
            {tradedCount}
          </Text>

          <Text style={styles.statLabel}>
            Takas Edilen
          </Text>
        </View>

      </View>

      {/* İlanlarım başlığı */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          İlanlarım
        </Text>

        <TouchableOpacity
          onPress={() => router.push('/create')}
        >
          <Text style={styles.addText}>
            + Yeni İlan
          </Text>
        </TouchableOpacity>
      </View>

      {/* Kullanıcının ilanları */}
      {loading ? (
        <ActivityIndicator
          size="large"
          color="#0C285A"
        />
      ) : error ? (
        <Text style={styles.emptyText}>
          {error}
        </Text>
      ) : listings.length === 0 ? (
        <Text style={styles.emptyText}>
          Henüz bir ilanınız bulunmuyor.
        </Text>
      ) : (
        listings.map((item) => (
          <View
            key={item.id}
            style={styles.listingCard}
          >

            {/* Ürün fotoğrafı */}
            {item.image ? (
              <Image
                source={{ uri: item.image }}
                style={styles.listingImage}
                resizeMode="contain"
              />
            ) : (
              <View style={styles.placeholder}>
                <Ionicons
                  name="image-outline"
                  size={26}
                  color="#94A3B8"
                />
              </View>
            )}

            {/* Ürün bilgileri */}
            <View style={styles.listingInfo}>
              <Text
                style={styles.listingTitle}
                numberOfLines={2}
              >
                {item.title}
              </Text>

              <Text style={styles.price}>
                {item.price}
              </Text>

              <Text
                style={[
                  styles.status,
                  {
                    color: getStatusColor(
                      item.availability
                    ),
                  },
                ]}
              >
                {getStatus(item.availability)}
              </Text>
            </View>

            {/* Sadece aktif ilanlar düzenlenebilir */}
            {item.availability === 'active' && (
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
                  size={21}
                  color="#0C285A"
                />
              </TouchableOpacity>
            )}

          </View>
        ))
      )}

      {/* Çıkış butonu */}
      <TouchableOpacity
        style={styles.logoutButton}
        onPress={handleLogout}
      >
        <Ionicons
          name="log-out-outline"
          size={21}
          color="#DC2626"
        />

        <Text style={styles.logoutText}>
          Çıkış Yap
        </Text>
      </TouchableOpacity>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 35,
  },

  heading: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0C285A',
    marginBottom: 22,
  },

  // Profil kartı
  profileCard: {
    backgroundColor: '#0C285A',
    padding: 25,
    borderRadius: 20,
    alignItems: 'center',
  },

  avatar: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 13,
  },

  userName: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '700',
    marginBottom: 6,
  },

  email: {
    color: '#DBEAFE',
    fontSize: 13,
    textAlign: 'center',
  },

  universityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 15,
  },

  university: {
    color: '#99F6E4',
    fontSize: 12,
    fontWeight: '600',
  },

  // İstatistik kartları
  statistics: {
    flexDirection: 'row',
    gap: 9,
    marginVertical: 20,
  },

  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingVertical: 17,
    alignItems: 'center',
  },

  statNumber: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0C285A',
  },

  statLabel: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 5,
    fontWeight: '600',
  },

  // İlanlarım başlığı
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },

  sectionTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: '#0C285A',
  },

  addText: {
    color: '#0F766E',
    fontSize: 14,
    fontWeight: '700',
  },

  // İlan kartı
  listingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
    gap: 12,
  },

  listingImage: {
    width: 70,
    height: 70,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },

  placeholder: {
    width: 70,
    height: 70,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },

  listingInfo: {
    flex: 1,
  },

  listingTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },

  price: {
    fontSize: 14,
    color: '#0F766E',
    fontWeight: '700',
    marginVertical: 4,
  },

  status: {
    fontSize: 12,
    fontWeight: '600',
  },

  editButton: {
    padding: 10,
    backgroundColor: '#EFF6FF',
    borderRadius: 9,
  },

  // Boş liste ve hata mesajı
  emptyText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 20,
    marginBottom: 20,
  },

  // Çıkış butonu
  logoutButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderRadius: 12,
    padding: 15,
    marginTop: 20,
    borderWidth: 1,
    borderColor: '#FECACA',
  },

  logoutText: {
    color: '#DC2626',
    fontWeight: '700',
    fontSize: 15,
  },
});