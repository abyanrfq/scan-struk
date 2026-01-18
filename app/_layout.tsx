import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { onAuthStateChanged, auth, getCurrentUser } from '../lib/auth';
import { ActivityIndicator, View } from 'react-native';

export default function RootLayout() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const currentUser = getCurrentUser();
    const hasValidUser = !!currentUser && currentUser.uid;

    // If user is authenticated but NOT in auth group - redirect to dashboard
    if (hasValidUser && !inAuthGroup) {
      router.replace('/(auth)');
    }
    // If user is NOT authenticated and IN auth group - redirect to login
    // This catches logout from anywhere (dashboard, history, scan)
    else if (!hasValidUser && inAuthGroup) {
      router.replace('/');
    }
  }, [user, segments, loading, router]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }} />
  );
}
