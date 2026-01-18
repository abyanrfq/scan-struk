import React, { createContext, useContext, useState, useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { lightColors, darkColors } from '../constants/colors';

type ThemeContextType = {
    isDarkMode: boolean;
    toggleTheme: () => void;
    setTheme: (dark: boolean) => void;
    colors: typeof lightColors;
};

const ThemeContext = createContext<ThemeContextType>({
    isDarkMode: false,
    toggleTheme: () => { },
    setTheme: () => { },
    colors: lightColors,
});

export const useTheme = () => useContext(ThemeContext);

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
    const systemColorScheme = useColorScheme();
    const [isDarkMode, setIsDarkMode] = useState(false);

    // Initialize from system preference if desired, or default to light
    // For now, we start with light or user preference validation? 
    // Let's stick to explicit toggle for now as per user interaction flow.

    const toggleTheme = () => {
        setIsDarkMode(prev => !prev);
    };
    const setTheme = (dark: boolean) => {
        setIsDarkMode(dark);
    };

    const colors = isDarkMode ? darkColors : lightColors;

    return (
        <ThemeContext.Provider value={{ isDarkMode, toggleTheme, setTheme, colors }}>
            {children}
        </ThemeContext.Provider>
    );
};
