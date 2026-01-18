// app/index.tsx
import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { router } from 'expo-router';
import { login, register } from '../lib/auth';
import {
  getResponsiveFontSize,
  getResponsivePadding,
  getResponsiveMargin,
  getResponsiveIconSize,
  SCREEN_WIDTH,
} from '../utils/responsive';
import { colors } from '../constants/colors';

export default function AuthScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);

  const handleAuth = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please fill all fields');
      return;
    }

    if (!isLogin && !name) {
      Alert.alert('Error', 'Please enter your name');
      return;
    }

    setLoading(true);

    try {
      let result;

      if (isLogin) {
        result = await login(email, password);
      } else {
        result = await register(email, password, name);
      }

      console.log('Auth result:', result);

      if (result.success) {
        // Navigation akan ditangani oleh _layout.tsx melalui onAuthStateChanged
        // router.replace('/(auth)'); // REMOVED: Causing race condition with root layout
      } else {
        Alert.alert('Error', result.error);
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <View style={styles.header}>
        <Text style={styles.title}>SmartMoney</Text>
        <Text style={styles.subtitle}>Track your expenses smartly</Text>
      </View>

      <View style={styles.form}>
        {!isLogin && (
          <TextInput
            style={styles.input}
            placeholder="Full Name"
            value={name}
            onChangeText={setName}
            editable={!loading}
          />
        )}

        <TextInput
          style={styles.input}
          placeholder="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          editable={!loading}
        />

        <TextInput
          style={styles.input}
          placeholder="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          editable={!loading}
        />

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleAuth}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? 'Processing...' : (isLogin ? 'Login' : 'Register')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.switchButton}
          onPress={() => setIsLogin(!isLogin)}
          disabled={loading}
        >
          <Text style={styles.switchText}>
            {isLogin
              ? "Don't have an account? Register"
              : "Already have an account? Login"}
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    paddingHorizontal: getResponsivePadding(24),
  },
  header: {
    alignItems: 'center',
    marginBottom: getResponsiveMargin(56),
    paddingTop: getResponsivePadding(20),
  },
  title: {
    fontSize: getResponsiveFontSize(42),
    fontWeight: '700',
    color: colors.primary,
    letterSpacing: -0.8,
    marginBottom: getResponsiveMargin(12),
    textAlign: 'center',
  },
  subtitle: {
    fontSize: getResponsiveFontSize(17),
    color: colors.textSecondary,
    fontWeight: '400',
    textAlign: 'center',
    lineHeight: getResponsiveFontSize(24),
  },
  form: {
    backgroundColor: colors.backgroundSecondary,
    borderRadius: 20,
    padding: getResponsivePadding(32),
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 3,
    maxWidth: SCREEN_WIDTH > 600 ? 480 : '100%',
    alignSelf: 'center',
    width: '100%',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  input: {
    height: SCREEN_WIDTH < 375 ? 54 : 58,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: getResponsivePadding(20),
    marginBottom: getResponsiveMargin(18),
    fontSize: getResponsiveFontSize(16),
    backgroundColor: colors.background,
    color: colors.textPrimary,
    fontWeight: '400',
  },
  button: {
    backgroundColor: colors.primary,
    height: SCREEN_WIDTH < 375 ? 54 : 58,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: getResponsiveMargin(12),
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  buttonDisabled: {
    backgroundColor: colors.primaryLight,
    shadowOpacity: 0,
    elevation: 0,
  },
  buttonText: {
    color: colors.backgroundSecondary,
    fontSize: getResponsiveFontSize(17),
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  switchButton: {
    marginTop: getResponsiveMargin(24),
    alignItems: 'center',
    paddingVertical: getResponsivePadding(8),
  },
  switchText: {
    color: colors.primary,
    fontSize: getResponsiveFontSize(15),
    fontWeight: '500',
  },
});

