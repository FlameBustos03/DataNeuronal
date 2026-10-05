"""
Market Data Fetcher Module
Fetches market data from Yahoo Finance and other sources
"""

import yfinance as yf
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import warnings

warnings.filterwarnings('ignore')

class MarketDataFetcher:
    """Fetch and process market data"""
    
    def __init__(self):
        self.cache = {}
    
    def fetch_historical_data(self, ticker, period='1y', interval='1d'):
        """
        Fetch historical market data
        
        Args:
            ticker: Stock/commodity ticker symbol
            period: Data period (e.g., '1y', '3m', '1d')
            interval: Data interval (e.g., '1d', '1h', '5m')
        
        Returns:
            pd.DataFrame: Historical data with OHLCV columns
        """
        try:
            cache_key = f"{ticker}_{period}_{interval}"
            
            # Check cache
            if cache_key in self.cache:
                cached_data, cached_time = self.cache[cache_key]
                # Refresh cache every hour
                if (datetime.now() - cached_time).seconds < 3600:
                    return cached_data
            
            # Fetch data from Yahoo Finance
            print(f"📊 Fetching data for {ticker}...")
            data = yf.download(ticker, period=period, interval=interval, progress=False)
            
            if data is None or data.empty:
                print(f"⚠️ No data found for {ticker}")
                return None
            
            # Ensure required columns
            required_columns = ['Open', 'High', 'Low', 'Close', 'Volume']
            for col in required_columns:
                if col not in data.columns:
                    data[col] = np.nan
            
            # Cache the data
            self.cache[cache_key] = (data, datetime.now())
            
            print(f"✅ Data fetched successfully: {len(data)} records")
            return data
        
        except Exception as e:
            print(f"❌ Error fetching data: {str(e)}")
            return None
    
    def fetch_multiple_assets(self, tickers, period='1y'):
        """
        Fetch data for multiple assets
        
        Args:
            tickers: List of ticker symbols
            period: Data period
        
        Returns:
            dict: Dictionary with ticker as key and DataFrame as value
        """
        data = {}
        for ticker in tickers:
            data[ticker] = self.fetch_historical_data(ticker, period)
        return data
    
    def calculate_returns(self, data):
        """Calculate daily returns"""
        if data is None or data.empty:
            return None
        return data['Close'].pct_change()
    
    def calculate_correlation(self, data_list):
        """
        Calculate correlation between multiple assets
        
        Args:
            data_list: List of price series or DataFrames
        
        Returns:
            pd.DataFrame: Correlation matrix
        """
        try:
            prices = []
            for data in data_list:
                if isinstance(data, pd.DataFrame):
                    prices.append(data['Close'])
                else:
                    prices.append(data)
            
            df = pd.concat(prices, axis=1)
            correlation = df.corr()
            return correlation
        
        except Exception as e:
            print(f"Error calculating correlation: {str(e)}")
            return None
    
    def prepare_training_data(self, data, lookback=60, test_split=0.2):
        """
        Prepare data for LSTM training
        
        Args:
            data: Historical price data
            lookback: Number of historical periods to use
            test_split: Proportion of data for testing
        
        Returns:
            tuple: (X_train, y_train, X_test, y_test, scaler)
        """
        try:
            from sklearn.preprocessing import MinMaxScaler
            
            prices = data['Close'].values.reshape(-1, 1)
            
            # Normalize data
            scaler = MinMaxScaler(feature_range=(0, 1))
            scaled_prices = scaler.fit_transform(prices)
            
            # Create sequences
            X, y = [], []
            for i in range(len(scaled_prices) - lookback):
                X.append(scaled_prices[i:i + lookback])
                y.append(scaled_prices[i + lookback])
            
            X = np.array(X)
            y = np.array(y)
            
            # Split into train and test
            split_idx = int(len(X) * (1 - test_split))
            X_train, X_test = X[:split_idx], X[split_idx:]
            y_train, y_test = y[:split_idx], y[split_idx:]
            
            return X_train, y_train, X_test, y_test, scaler
        
        except Exception as e:
            print(f"Error preparing training data: {str(e)}")
            return None, None, None, None, None
