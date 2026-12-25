import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type MenuItem = {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  route: '/home' | '/my-trades' | '/create' | '/my-sales' | '/profile';
};

const menuItems: MenuItem[] = [
  {
    title: 'Ana Sayfa',
    icon: 'home-outline',
    activeIcon: 'home',
    route: '/home',
  },
  {
    title: 'Takaslarım',
    icon: 'swap-horizontal-outline',
    activeIcon: 'swap-horizontal',
    route: '/my-trades',
  },
  {
    title: 'İlan Ekle',
    icon: 'add',
    activeIcon: 'add',
    route: '/create',
  },
  {
    title: 'Satışlarım',
    icon: 'bag-handle-outline',
    activeIcon: 'bag-handle',
    route: '/my-sales',
  },
  {
    title: 'Profil',
    icon: 'person-outline',
    activeIcon: 'person',
    route: '/profile',
  },
];

export default function BottomNav() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();

  const handleNavigation = (route: MenuItem['route']) => {
    if (pathname === route) return;

    if (route === '/create') {
      router.push('/create');
      return;
    }

    router.navigate(route);
  };

  return (
    <View
      style={[
        styles.container,
        { paddingBottom: Math.max(insets.bottom, 10) },
      ]}
    >
      {menuItems.map((item) => {
        const isActive = pathname === item.route;
        const isAddButton = item.route === '/create';

        return (
          <TouchableOpacity
            key={item.route}
            style={styles.menuItem}
            activeOpacity={0.7}
            onPress={() => handleNavigation(item.route)}
          >
            {isAddButton ? (
              <View style={styles.addButton}>
                <Ionicons
                  name="add"
                  size={29}
                  color="#FFFFFF"
                />
              </View>
            ) : (
              <Ionicons
                name={isActive ? item.activeIcon : item.icon}
                size={23}
                color={isActive ? '#0C285A' : '#64748B'}
              />
            )}

            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[
                styles.menuText,
                isActive && styles.activeText,
                isAddButton && styles.addText,
              ]}
            >
              {item.title}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 10,
    paddingHorizontal: 4,
    shadowColor: '#0C285A',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 8,
  },

  menuItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    gap: 5,
  },

  menuText: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '500',
    textAlign: 'center',
  },

  activeText: {
    color: '#0C285A',
    fontWeight: '800',
  },

  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#0C285A',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: -12,
    shadowColor: '#0C285A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 5,
  },

  addText: {
    color: '#0C285A',
    fontWeight: '700',
  },
});