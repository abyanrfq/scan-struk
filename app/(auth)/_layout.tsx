// app/(auth)/_layout.tsx
import { Tabs, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { TouchableOpacity, Alert, Platform, View, StyleSheet } from 'react-native';
import { logout } from '../../lib/auth';
import { useState, useCallback } from 'react';
import { ConfirmDialog } from '../../components/confirm-dialog';

export default function AuthLayout() {
  const router = useRouter();
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);

  const performLogout = useCallback(async () => {
    setShowLogoutDialog(false);
    
    try {
      const result = await logout();

      if (result.success) {
        // Wait for Firebase to complete the signOut
        setTimeout(() => {
          // Navigate to root login page
          router.replace('/');
        }, 150);
      } else {
        const errorMsg = result.error || 'Failed to logout';
        if (Platform.OS === 'web') {
          if (typeof window !== 'undefined') {
            alert(errorMsg);
          }
        } else {
          Alert.alert('Error', errorMsg);
        }
      }
    } catch (error: any) {
      const errorMsg = error.message || 'Failed to logout';
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') {
          alert(errorMsg);
        }
      } else {
        Alert.alert('Error', errorMsg);
      }
    }
  }, [router]);

  const handleLogoutClick = useCallback(() => {
    setShowLogoutDialog(true);
  }, []);

  const confirmLogout = useCallback(async () => {
    await performLogout();
  }, [performLogout]);

  const cancelLogout = useCallback(() => {
    setShowLogoutDialog(false);
  }, []);

  return (
    <>
      <ConfirmDialog
        visible={showLogoutDialog}
        title="Logout"
        message="Apakah Anda yakin ingin logout?"
        onConfirm={confirmLogout}
        onCancel={cancelLogout}
      />
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: '#4CAF50',
          headerRight: () => (
            <TouchableOpacity
              onPress={handleLogoutClick}
              style={{
                marginRight: 15,
                padding: 8,
                minWidth: 40,
                minHeight: 40,
                justifyContent: 'center',
                alignItems: 'center',
                zIndex: 1000,
              }}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <MaterialIcons name="logout" size={24} color="#666" />
            </TouchableOpacity>
          ),
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Dashboard',
            tabBarIcon: ({ color, size }) => (
              <MaterialIcons name="dashboard" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="scan/index"
          options={{
            title: 'Scan',
            tabBarIcon: ({ color, size, focused }) => (
              <View style={styles.scanIconContainer}>
                <MaterialIcons
                  name="camera-alt"
                  size={24}
                  color="#fff"
                />
              </View>
            ),
            tabBarButton: (props) => {
              const isFocused = props.accessibilityState?.selected;
              return (
                <View style={styles.scanTabButtonContainer}>
                  <TouchableOpacity
                    {...props}
                    style={[
                      styles.scanTabButton,
                      isFocused && styles.scanTabButtonActive
                    ]}
                    activeOpacity={0.8}
                  >
                    {props.children}
                  </TouchableOpacity>
                </View>
              );
            },
          }}
        />
        <Tabs.Screen
          name="history/index"
          options={{
            title: 'History',
            tabBarIcon: ({ color, size, focused }) => (
              <MaterialIcons
                name="history"
                size={size}
                color={focused ? color : '#999'}
              />
            ),
          }}
        />
      </Tabs>
    </>
  );
}

const styles = StyleSheet.create({
  scanTabButtonContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  scanTabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4CAF50',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
    minWidth: 70,
    shadowColor: '#4CAF50',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  scanTabButtonActive: {
    backgroundColor: '#45a049',
    shadowOpacity: 0.4,
    elevation: 6,
  },
  scanIconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});