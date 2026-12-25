import { useEffect, useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';

import { auth } from '../firebaseConfig';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);

  const [verificationEmail, setVerificationEmail] =
    useState('');

  const [focused, setFocused] = useState<
    'email' | 'password' | null
  >(null);

  // Mevcut oturumu kontrol eder.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (
        user &&
        !user.emailVerified &&
        user.email?.endsWith('@usr.aku.edu.tr')
      ) {
        setVerificationEmail(user.email);
      } else {
        setVerificationEmail('');
      }

      setChecking(false);
    });

    return unsubscribe;
  }, []);

  // Giriş ve kayıt işlemleri
  const handleAuthentication = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (loading) return;

    if (!cleanEmail || !password) {
      Alert.alert(
        'Hata',
        'Lütfen tüm alanları doldurun.'
      );
      return;
    }

    // Sadece okul e-postasına izin verir.
    if (!cleanEmail.endsWith('@usr.aku.edu.tr')) {
      Alert.alert(
        'Erişim Reddedildi',
        'Sadece @usr.aku.edu.tr uzantılı okul e-postası kullanabilirsiniz.'
      );
      return;
    }

    if (!isLogin && password.length < 6) {
      Alert.alert(
        'Geçersiz Şifre',
        'Şifreniz en az 6 karakter olmalıdır.'
      );
      return;
    }

    setLoading(true);

    try {
      if (isLogin) {
        // Mevcut kullanıcı girişi
        await signInWithEmailAndPassword(
          auth,
          cleanEmail,
          password
        );
      } else {
        // Yeni kullanıcı kaydı
        const result =
          await createUserWithEmailAndPassword(
            auth,
            cleanEmail,
            password
          );

        // Yeni kayıt olan kullanıcıya doğrulama maili gönder.
        try {
          await sendEmailVerification(result.user);

          Alert.alert(
            'Doğrulama Maili Gönderildi',
            'Lütfen okul e-posta adresinize gönderilen bağlantıya tıklayın.'
          );
        } catch {
          Alert.alert(
            'Mail Gönderilemedi',
            'Hesabınız oluşturuldu. Doğrulama mailini tekrar gönderebilirsiniz.'
          );
        }
      }

      setPassword('');
    } catch (error: any) {
      switch (error.code) {
        case 'auth/invalid-email':
          Alert.alert(
            'Hata',
            'Geçerli bir e-posta adresi girin.'
          );
          break;

        case 'auth/email-already-in-use':
          Alert.alert(
            'Hesap Mevcut',
            'Bu e-posta zaten kayıtlı. Giriş yapmayı deneyin.'
          );
          break;

        case 'auth/weak-password':
          Alert.alert(
            'Zayıf Şifre',
            'En az 6 karakterli bir şifre belirleyin.'
          );
          break;

        case 'auth/invalid-credential':
        case 'auth/user-not-found':
        case 'auth/wrong-password':
          Alert.alert(
            'Giriş Başarısız',
            'E-posta veya şifre hatalı.'
          );
          break;

        case 'auth/too-many-requests':
          Alert.alert(
            'Çok Fazla Deneme',
            'Lütfen bir süre sonra tekrar deneyin.'
          );
          break;

        case 'auth/network-request-failed':
          Alert.alert(
            'Bağlantı Hatası',
            'İnternet bağlantınızı kontrol edin.'
          );
          break;

        default:
          Alert.alert(
            'Hata',
            'İşlem gerçekleştirilemedi.'
          );

          console.log('Giriş hatası:', error);
      }
    } finally {
      setLoading(false);
    }
  };

  // Doğrulama mailini tekrar gönderir.
  const resendVerification = async () => {
    const user = auth.currentUser;

    if (!user || loading) return;

    setLoading(true);

    try {
      await sendEmailVerification(user);

      Alert.alert(
        'Mail Gönderildi',
        'Okul e-postanızın gelen kutusunu ve istenmeyen posta klasörünü kontrol edin.'
      );
    } catch (error: any) {
      if (error.code === 'auth/too-many-requests') {
        Alert.alert(
          'Lütfen Bekleyin',
          'Çok fazla mail gönderme isteği yapıldı. Bir süre sonra tekrar deneyin.'
        );
      } else {
        Alert.alert(
          'Hata',
          'Doğrulama maili gönderilemedi.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  // Kullanıcı maildeki bağlantıya tıkladıktan sonra çalışır.
  const checkVerification = async () => {
    const user = auth.currentUser;

    if (!user || loading) return;

    setLoading(true);

    try {
      // Firebase'den güncel kullanıcı bilgilerini al.
      await user.reload();

      if (user.emailVerified) {
        // Firebase güvenlik bilgilerini yenile.
        await user.getIdToken(true);

        // _layout.tsx otomatik olarak ana sayfayı açar.
      } else {
        Alert.alert(
          'Doğrulama Bekleniyor',
          'Henüz e-posta adresiniz doğrulanmamış. Lütfen maildeki bağlantıya tıklayın.'
        );
      }
    } catch {
      Alert.alert(
        'Hata',
        'Doğrulama durumu kontrol edilemedi.'
      );
    } finally {
      setLoading(false);
    }
  };

  // Doğrulama ekranından giriş ekranına dön.
  const returnToLogin = async () => {
    if (loading) return;

    try {
      await signOut(auth);

      setPassword('');
      setVerificationEmail('');
      setIsLogin(true);
      setShowPassword(false);
    } catch {
      Alert.alert(
        'Hata',
        'Oturum kapatılamadı.'
      );
    }
  };

  // Şifre sıfırlama
  const handleForgotPassword = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (loading) return;

    if (!cleanEmail) {
      Alert.alert(
        'E-posta Gerekli',
        'Lütfen önce e-posta adresinizi girin.'
      );
      return;
    }

    if (!cleanEmail.endsWith('@usr.aku.edu.tr')) {
      Alert.alert(
        'Geçersiz E-posta',
        'Okul e-posta adresinizi girin.'
      );
      return;
    }

    setLoading(true);

    try {
      await sendPasswordResetEmail(auth, cleanEmail);

      Alert.alert(
        'Şifre Sıfırlama',
        'Bu adres kayıtlıysa şifre sıfırlama bağlantısı gönderilecektir.'
      );
    } catch {
      Alert.alert(
        'Hata',
        'Şifre sıfırlama işlemi gerçekleştirilemedi.'
      );
    } finally {
      setLoading(false);
    }
  };

  // Yükleme ekranı
  if (checking) {
    return (
      <View style={styles.loadingContainer}>
        <Image
          source={require('../../assets/images/campusswap-logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />

        <ActivityIndicator
          size="large"
          color="#0C285A"
        />
      </View>
    );
  }

  // E-posta doğrulama ekranı
  if (verificationEmail) {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContainer}
      >
        <Image
          source={require('../../assets/images/campusswap-logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />

        <Text style={styles.title}>
          E-postanı Doğrula
        </Text>

        <Text style={styles.verificationDescription}>
          CampusSwap’i kullanabilmek için okul e-posta
          adresini doğrulaman gerekiyor.
        </Text>

        <View style={styles.emailBox}>
          <Text style={styles.emailText}>
            {verificationEmail}
          </Text>
        </View>

        <Text style={styles.verificationDescription}>
          Okulunun Zimbra posta kutusunu kontrol et.
          Doğrulama bağlantısına tıkladıktan sonra
          aşağıdaki butona bas.
        </Text>

        <TouchableOpacity
          style={[
            styles.button,
            loading && styles.disabledButton,
          ]}
          onPress={checkVerification}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>
              E-postamı Doğruladım
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.resendButton}
          onPress={resendVerification}
          disabled={loading}
        >
          <Text style={styles.resendText}>
            Doğrulama Maili Gönder / Tekrar Gönder
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.switchButton}
          onPress={returnToLogin}
          disabled={loading}
        >
          <Text style={styles.switchText}>
            Giriş ekranına dön
          </Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // Giriş ve kayıt ekranı
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Image
          source={require('../../assets/images/campusswap-logo.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="CampusSwap logosu"
        />

        <Text style={styles.title}>
          CampusSwap
        </Text>

        <Text style={styles.subtitle}>
          Kampüsün ikinci el ve takas platformu
        </Text>

        <View style={styles.segment}>
          <TouchableOpacity
            style={[
              styles.segmentItem,
              isLogin && styles.segmentItemActive,
            ]}
            onPress={() => setIsLogin(true)}
            disabled={loading}
          >
            <Text
              style={[
                styles.segmentText,
                isLogin && styles.segmentTextActive,
              ]}
            >
              Giriş Yap
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.segmentItem,
              !isLogin && styles.segmentItemActive,
            ]}
            onPress={() => setIsLogin(false)}
            disabled={loading}
          >
            <Text
              style={[
                styles.segmentText,
                !isLogin && styles.segmentTextActive,
              ]}
            >
              Kayıt Ol
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.label}>
          Okul E-postası
        </Text>

        <TextInput
          style={[
            styles.input,
            focused === 'email' && styles.inputFocused,
          ]}
          placeholder="ad.soyad@usr.aku.edu.tr"
          placeholderTextColor="#94A3B8"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          value={email}
          onChangeText={setEmail}
          onFocus={() => setFocused('email')}
          onBlur={() => setFocused(null)}
          editable={!loading}
        />

        <Text style={styles.label}>
          Şifre
        </Text>

        <View
          style={[
            styles.passwordWrap,
            focused === 'password' && styles.inputFocused,
          ]}
        >
          <TextInput
            style={styles.passwordInput}
            placeholder="En az 6 karakter"
            placeholderTextColor="#94A3B8"
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            value={password}
            onChangeText={setPassword}
            onFocus={() => setFocused('password')}
            onBlur={() => setFocused(null)}
            editable={!loading}
          />

          <TouchableOpacity
            onPress={() => setShowPassword(!showPassword)}
          >
            <Text style={styles.showText}>
              {showPassword ? 'Gizle' : 'Göster'}
            </Text>
          </TouchableOpacity>
        </View>

        {isLogin && (
          <TouchableOpacity
            style={styles.forgotButton}
            onPress={handleForgotPassword}
            disabled={loading}
          >
            <Text style={styles.forgotText}>
              Şifremi Unuttum
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[
            styles.button,
            loading && styles.disabledButton,
          ]}
          onPress={handleAuthentication}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>
              {isLogin ? 'Giriş Yap' : 'Kayıt Ol'}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.switchButton}
          onPress={() => setIsLogin(!isLogin)}
          disabled={loading}
        >
          <Text style={styles.switchText}>
            {isLogin
              ? 'Hesabın yok mu? Kayıt Ol'
              : 'Zaten hesabın var mı? Giriş Yap'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 26,
    paddingVertical: 50,
  },

  loadingContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },

  logo: {
    width: 110,
    height: 110,
    borderRadius: 26,
    alignSelf: 'center',
    marginBottom: 18,
  },

  title: {
    fontSize: 34,
    fontWeight: '800',
    color: '#0C285A',
    textAlign: 'center',
    marginBottom: 7,
    letterSpacing: -0.8,
  },

  subtitle: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 34,
  },

  segment: {
    flexDirection: 'row',
    backgroundColor: '#EEF2F7',
    borderRadius: 12,
    padding: 5,
    marginBottom: 26,
  },

  segmentItem: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 9,
    alignItems: 'center',
  },

  segmentItemActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    elevation: 2,
  },

  segmentText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#64748B',
  },

  segmentTextActive: {
    color: '#0C285A',
    fontWeight: '700',
  },

  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 8,
  },

  input: {
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 15,
    borderRadius: 12,
    marginBottom: 18,
    fontSize: 16,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },

  inputFocused: {
    borderColor: '#0C285A',
  },

  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 15,
    marginBottom: 12,
    backgroundColor: '#FFFFFF',
  },

  passwordInput: {
    flex: 1,
    paddingVertical: 15,
    fontSize: 16,
    color: '#0F172A',
  },

  showText: {
    color: '#0C285A',
    fontWeight: '700',
    fontSize: 14,
    paddingLeft: 12,
  },

  forgotButton: {
    alignSelf: 'flex-end',
    marginBottom: 20,
  },

  forgotText: {
    fontSize: 14,
    color: '#0C285A',
    fontWeight: '600',
  },

  button: {
    backgroundColor: '#0C285A',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    minHeight: 54,
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },

  disabledButton: {
    opacity: 0.6,
  },

  switchButton: {
    marginTop: 24,
    alignItems: 'center',
  },

  switchText: {
    color: '#0C285A',
    fontSize: 14,
    fontWeight: '600',
  },

  verificationDescription: {
    fontSize: 15,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 23,
    marginVertical: 16,
  },

  emailBox: {
    backgroundColor: '#EEF2F7',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginVertical: 8,
  },

  emailText: {
    color: '#0C285A',
    fontSize: 15,
    fontWeight: '700',
  },

  resendButton: {
    borderWidth: 1.5,
    borderColor: '#0C285A',
    borderRadius: 12,
    padding: 15,
    alignItems: 'center',
    marginTop: 14,
  },

  resendText: {
    color: '#0C285A',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
});