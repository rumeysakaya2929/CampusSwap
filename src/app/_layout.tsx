import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import {
  ActivityIndicator,
  StyleSheet,
  View,
} from 'react-native';

import { onIdTokenChanged } from 'firebase/auth';

import BottomNav from '../components/BottomNav';
import { auth } from '../firebaseConfig';

export default function RootLayout() {
  const [checking, setChecking] = useState(true);
  const [verified, setVerified] = useState(false);

  // Kullanıcının oturum ve doğrulama durumunu kontrol eder.
  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, (user) => {
      const allowed =
        user !== null &&
        user.emailVerified &&
        user.email?.endsWith('@usr.aku.edu.tr') === true;

      setVerified(allowed);
      setChecking(false);
    });

    return unsubscribe;
  }, []);

  // Firebase oturum bilgileri yüklenirken gösterilir.
  if (checking) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator
          size="large"
          color="#0C285A"
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      <View style={styles.content}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: {
              backgroundColor: '#F8FAFC',
            },
          }}
        >
          {/* Giriş ve doğrulama ekranı */}
          <Stack.Protected guard={!verified}>
            <Stack.Screen name="index" />
          </Stack.Protected>

          {/* Sadece doğrulanmış kullanıcılar erişebilir */}
          <Stack.Protected guard={verified}>
            <Stack.Screen name="home" />
            <Stack.Screen name="create" />
            <Stack.Screen name="edit" />
            <Stack.Screen name="trade" />
            <Stack.Screen name="my-trades" />
            <Stack.Screen name="my-sales" />
            <Stack.Screen name="profile" />
          </Stack.Protected>
        </Stack>
      </View>

      {/* Alt menü yalnızca doğrulanmış kullanıcılara görünür */}
      {verified && <BottomNav />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  content: {
    flex: 1,
  },

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
});