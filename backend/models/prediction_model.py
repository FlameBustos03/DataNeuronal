"""
Experimental research module: optional LSTM scaffolding for time-series study.

Not used as a live market predictor in the desk. The Forecast UI builds paths from
LIVE candles + technical indicators. This file remains for offline research only —
no accuracy or performance claims are published from this model.
"""

import numpy as np
import pandas as pd
from sklearn.preprocessing import MinMaxScaler
import warnings

warnings.filterwarnings('ignore')

class PredictionModel:
    """Optional LSTM scaffolding for research — not a production forecast."""
    
    def __init__(self):
        self.model = None
        self.scaler = None
        self.lookback = 60
        self.is_trained = False
    
    def create_lstm_model(self, lookback=60):
        """
        Build an LSTM stack for experimental offline study.
        
        Args:
            lookback: Number of historical periods to use
        
        Returns:
            Keras model, or None if TensorFlow is unavailable
        """
        try:
            from tensorflow import keras
            from tensorflow.keras import layers
            
            model = keras.Sequential([
                layers.LSTM(100, activation='relu', input_shape=(lookback, 1), return_sequences=True),
                layers.Dropout(0.2),
                layers.LSTM(100, activation='relu', return_sequences=False),
                layers.Dropout(0.2),
                layers.Dense(50, activation='relu'),
                layers.Dense(25, activation='relu'),
                layers.Dense(1)
            ])
            
            model.compile(optimizer='adam', loss='mse', metrics=['mae'])
            return model
        
        except ImportError:
            print("TensorFlow not available. LSTM research model skipped.")
            return None
    
    def prepare_sequences(self, data, lookback=60):
        """Prepare sequences for LSTM research runs."""
        X, y = [], []
        for i in range(len(data) - lookback):
            X.append(data[i:i + lookback])
            y.append(data[i + lookback])
        return np.array(X), np.array(y)
    
    def train(self, historical_data, epochs=50, batch_size=32):
        """
        Fit the research model on a price series (offline only).
        
        Does not expose accuracy claims to the desk UI.
        
        Args:
            historical_data: Historical price data
            epochs: Number of training epochs
            batch_size: Batch size for training
        """
        try:
            # Prepare data
            prices = historical_data['Close'].values.reshape(-1, 1)
            
            # Normalize
            self.scaler = MinMaxScaler(feature_range=(0, 1))
            scaled_prices = self.scaler.fit_transform(prices)
            
            # Create sequences
            X, y = self.prepare_sequences(scaled_prices, self.lookback)
            
            # Create and train model
            self.model = self.create_lstm_model(self.lookback)
            
            if self.model is not None:
                X = X.reshape((X.shape[0], X.shape[1], 1))
                self.model.fit(X, y, epochs=epochs, batch_size=batch_size, verbose=0)
                self.is_trained = True
            else:
                self.is_trained = False
        
        except Exception as e:
            print(f"Error training research model: {str(e)}")
            self.is_trained = False
    
    def predict(self, historical_data, days_ahead=7):
        """
        Research-only forward pass. Prefer LIVE candle + indicator paths in the UI.
        
        Args:
            historical_data: Historical price data
            days_ahead: Number of steps to project
        
        Returns:
            list: Research series values (not a published prediction)
        """
        try:
            prices = historical_data['Close'].values.reshape(-1, 1)
            
            # Normalize if not already done
            if self.scaler is None:
                self.scaler = MinMaxScaler(feature_range=(0, 1))
                self.scaler.fit(prices)
            
            scaled_prices = self.scaler.transform(prices)
            
            # Use last lookback period for the research forward pass
            current_sequence = scaled_prices[-self.lookback:].reshape(1, self.lookback, 1)
            predictions = []
            
            if self.model is not None and self.is_trained:
                for _ in range(days_ahead):
                    next_pred = self.model.predict(current_sequence, verbose=0)
                    predictions.append(next_pred[0, 0])
                    
                    # Update sequence
                    current_sequence = np.append(current_sequence[0, 1:], [[next_pred[0, 0]]], axis=0)
                    current_sequence = current_sequence.reshape(1, self.lookback, 1)
            else:
                # Simple exponential smoothing fallback for offline experiments
                alpha = 0.3
                last_value = scaled_prices[-1, 0]
                
                for _ in range(days_ahead):
                    next_pred = alpha * last_value + (1 - alpha) * last_value
                    predictions.append(next_pred)
                    last_value = next_pred
            
            # Denormalize
            predictions = np.array(predictions).reshape(-1, 1)
            predictions = self.scaler.inverse_transform(predictions)
            
            return predictions.flatten().tolist()
        
        except Exception as e:
            print(f"Error in research forward pass: {str(e)}")
            last_price = historical_data['Close'].iloc[-1]
            avg_change = historical_data['Close'].pct_change().tail(5).mean()
            return [last_price * (1 + avg_change) ** (i + 1) for i in range(days_ahead)]
    
    def get_confidence_interval(self, historical_data, predictions, confidence=0.95):
        """Research helper: band around a series from historical return vol."""
        try:
            returns = historical_data['Close'].pct_change().dropna()
            std_error = returns.std()
            z_score = 1.96 if confidence == 0.95 else 2.576
            
            margins = [pred * std_error * z_score for pred in predictions]
            upper = [pred + margin for pred, margin in zip(predictions, margins)]
            lower = [pred - margin for pred, margin in zip(predictions, margins)]
            
            return lower, predictions, upper
        
        except Exception as e:
            print(f"Error calculating research band: {str(e)}")
            return predictions, predictions, predictions
