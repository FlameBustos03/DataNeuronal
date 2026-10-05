import { useState, useEffect, useCallback } from 'react';

export const themes = {
  dark: {
    name: 'dark',
    background: '#0a0e27',
    surface: '#141829',
    card: '#1a2037',
    border: '#2a3f5f',
    text: '#e0e3ff',
    textSecondary: '#9aa5c1',
    primary: '#1e90ff',
    success: '#26a69a',
    warning: '#ff9800',
    danger: '#ef5350',
    gradient1: 'linear-gradient(135deg, #08111f 0%, #0f172a 50%, #1a2a47 100%)',
    gradient2: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)',
    shadow: 'rgba(0, 0, 0, 0.8)',
  },
  light: {
    name: 'light',
    background: '#f8f9fa',
    surface: '#ffffff',
    card: '#f5f7fa',
    border: '#e0e6ed',
    text: '#1a1f36',
    textSecondary: '#6c757d',
    primary: '#0066ff',
    success: '#22c55e',
    warning: '#f59e0b',
    danger: '#ef4444',
    gradient1: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)',
    gradient2: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    shadow: 'rgba(0, 0, 0, 0.1)',
  }
};

export function useTheme() {
  const [theme, setTheme] = useState('dark');

  useEffect(() => {
    // Load saved theme from localStorage
    const savedTheme = localStorage.getItem('neuralTree_theme') || 'dark';
    setTheme(savedTheme);
    
    // Apply theme to document
    document.documentElement.setAttribute('data-theme', savedTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(prevTheme => {
      const newTheme = prevTheme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('neuralTree_theme', newTheme);
      document.documentElement.setAttribute('data-theme', newTheme);
      return newTheme;
    });
  }, []);

  const currentTheme = themes[theme];

  return {
    theme,
    toggleTheme,
    colors: currentTheme,
    isDark: theme === 'dark',
  };
}
