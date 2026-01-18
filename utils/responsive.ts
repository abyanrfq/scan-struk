import { Dimensions, Platform } from 'react-native';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Base dimensions (iPhone 12/13/14 - 390x844)
const BASE_WIDTH = 390;
const BASE_HEIGHT = 844;

// Scale factor based on screen width
const scale = (size: number) => (SCREEN_WIDTH / BASE_WIDTH) * size;

// Scale factor based on screen height
const verticalScale = (size: number) => (SCREEN_HEIGHT / BASE_HEIGHT) * size;

// Moderate scale - combines both width and height scaling
const moderateScale = (size: number, factor: number = 0.5) => 
  size + (scale(size) - size) * factor;

// Font scaling with limits
const fontScale = (size: number) => {
  const scaled = scale(size);
  // Limit font scaling to prevent too large/small fonts
  if (scaled > size * 1.3) return size * 1.3;
  if (scaled < size * 0.85) return size * 0.85;
  return scaled;
};

// Check if device is tablet
const isTablet = () => {
  const aspectRatio = SCREEN_HEIGHT / SCREEN_WIDTH;
  return (
    (Platform.OS === 'ios' && SCREEN_WIDTH >= 768) ||
    (Platform.OS === 'android' && SCREEN_WIDTH >= 600) ||
    aspectRatio < 1.6
  );
};

// Check if device is small (iPhone SE, etc)
const isSmallDevice = () => SCREEN_WIDTH < 375;

// Get responsive padding
const getResponsivePadding = (base: number) => {
  if (isTablet()) return base * 1.5;
  if (isSmallDevice()) return base * 0.9;
  return moderateScale(base);
};

// Get responsive margin
const getResponsiveMargin = (base: number) => {
  if (isTablet()) return base * 1.5;
  if (isSmallDevice()) return base * 0.9;
  return moderateScale(base);
};

// Get responsive font size
const getResponsiveFontSize = (base: number) => {
  if (isTablet()) return base * 1.2;
  if (isSmallDevice()) return base * 0.95;
  return fontScale(base);
};

// Get responsive icon size
const getResponsiveIconSize = (base: number) => {
  if (isTablet()) return base * 1.3;
  if (isSmallDevice()) return base * 0.9;
  return moderateScale(base, 0.3);
};

export {
  scale,
  verticalScale,
  moderateScale,
  fontScale,
  isTablet,
  isSmallDevice,
  getResponsivePadding,
  getResponsiveMargin,
  getResponsiveFontSize,
  getResponsiveIconSize,
  SCREEN_WIDTH,
  SCREEN_HEIGHT,
};

