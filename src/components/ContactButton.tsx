import {
    Alert,
    Linking,
    StyleSheet,
    Text,
    TouchableOpacity,
} from 'react-native';

export default function ContactButton({ email }: { email: string }) {

  const handleContact = () => {
    const subject = encodeURIComponent('CampusSwap - İletişim');

    const body = encodeURIComponent(
      'Merhaba, CampusSwap üzerinden işlemimiz kabul edildi. Kampüste nerede ve ne zaman buluşabiliriz?'
    );

    Linking.openURL(
      `mailto:${email}?subject=${subject}&body=${body}`
    ).catch(() => {
      Alert.alert('Hata', 'E-posta uygulaması açılamadı.');
    });
  };

  return (
    <TouchableOpacity
      style={styles.button}
      onPress={handleContact}
    >
      <Text style={styles.text}>
        ✉ İletişime Geç
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: '#E0F2FE',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 12,
  },

  text: {
    color: '#0369A1',
    fontSize: 14,
    fontWeight: '700',
  },
});