"""
Experimental research module: optional LSTM scaffolding for time-series study.

Not used as a live market predictor in the desk. The Forecast UI builds paths from
LIVE candles + technical indicators. This file remains for offline research only —
no accuracy or performance claims are published from this model to the product UI.

Rules for research honesty:
- Fit the scaler only on training folds (never on the predict window).
- Persist model + scaler under models/artifacts and reload instead of retraining.
- Validate with temporal walk-forward splits only (never random shuffles).
- Always report error against a naive baseline (tomorrow ≈ today).
"""

from __future__ import annotations

import json
import warnings
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple, Union

import numpy as np
import pandas as pd
from sklearn.preprocessing import MinMaxScaler

warnings.filterwarnings('ignore')

ARTIFACT_DIR = Path(__file__).resolve().parent / 'artifacts'


def prepare_sequences(
    data: np.ndarray, lookback: int = 60
) -> Tuple[np.ndarray, np.ndarray]:
    """Build (X, y) where y[t] is the step after window data[t:t+lookback]."""
    X, y = [], []
    flat = np.asarray(data, dtype=float).reshape(-1)
    for i in range(len(flat) - lookback):
        X.append(flat[i : i + lookback])
        y.append(flat[i + lookback])
    return np.asarray(X, dtype=float), np.asarray(y, dtype=float)


def naive_baseline_mae(y_true: Sequence[float], y_prev: Sequence[float]) -> float:
    """MAE of 'tomorrow = today' (y_prev is the last observed price before each y)."""
    yt = np.asarray(y_true, dtype=float).reshape(-1)
    yp = np.asarray(y_prev, dtype=float).reshape(-1)
    if len(yt) == 0 or len(yt) != len(yp):
        return float('nan')
    return float(np.mean(np.abs(yt - yp)))


def mae(y_true: Sequence[float], y_hat: Sequence[float]) -> float:
    yt = np.asarray(y_true, dtype=float).reshape(-1)
    yh = np.asarray(y_hat, dtype=float).reshape(-1)
    if len(yt) == 0 or len(yt) != len(yh):
        return float('nan')
    return float(np.mean(np.abs(yt - yh)))


def temporal_walk_forward_bounds(
    n: int, n_splits: int = 3, min_train: int = 80, test_size: Optional[int] = None
) -> List[Tuple[int, int, int]]:
    """
    Expanding-window temporal folds: train [0, train_end), test [train_end, test_end).

    Returns list of (train_end, test_start, test_end) index bounds into the price series.
    """
    if n_splits < 1 or n < min_train + 5:
        return []
    test_size = test_size or max(10, n // (n_splits + 2))
    folds: List[Tuple[int, int, int]] = []
    # Leave room for expanding train; last fold ends at n.
    cursor = min_train
    for _ in range(n_splits):
        train_end = cursor
        test_end = min(n, train_end + test_size)
        if train_end >= n - 2 or test_end <= train_end:
            break
        folds.append((train_end, train_end, test_end))
        cursor = test_end
        if cursor >= n:
            break
    return folds


class PredictionModel:
    """Optional LSTM scaffolding for research — not a production forecast."""

    def __init__(
        self,
        name: str = 'default',
        lookback: int = 60,
        artifact_dir: Optional[Union[str, Path]] = None,
    ):
        self.name = name
        self.model = None
        self.scaler: Optional[MinMaxScaler] = None
        self.lookback = lookback
        self.is_trained = False
        self.artifact_dir = Path(artifact_dir) if artifact_dir else ARTIFACT_DIR
        self.last_validation: Optional[Dict[str, Any]] = None

    def _paths(self) -> Dict[str, Path]:
        self.artifact_dir.mkdir(parents=True, exist_ok=True)
        base = self.artifact_dir / self.name
        return {
            'model': base.with_suffix('.keras'),
            'scaler': Path(str(base) + '.scaler.npz'),
            'meta': base.with_suffix('.meta.json'),
        }

    def create_lstm_model(self, lookback: Optional[int] = None):
        """Build an LSTM stack for experimental offline study."""
        lookback = lookback or self.lookback
        try:
            from tensorflow import keras
            from tensorflow.keras import layers

            model = keras.Sequential([
                keras.Input(shape=(lookback, 1)),
                layers.LSTM(100, activation='relu', return_sequences=True),
                layers.Dropout(0.2),
                layers.LSTM(100, activation='relu', return_sequences=False),
                layers.Dropout(0.2),
                layers.Dense(50, activation='relu'),
                layers.Dense(25, activation='relu'),
                layers.Dense(1),
            ])
            model.compile(optimizer='adam', loss='mse', metrics=['mae'])
            return model
        except ImportError:
            print('TensorFlow not available. LSTM research model skipped.')
            return None

    def save(self) -> bool:
        """Persist Keras weights + scaler (fitted on train only) + meta."""
        if self.model is None or self.scaler is None or not self.is_trained:
            return False
        paths = self._paths()
        try:
            self.model.save(paths['model'])
            np.savez(
                paths['scaler'],
                min_=np.asarray(self.scaler.min_, dtype=float),
                scale_=np.asarray(self.scaler.scale_, dtype=float),
                data_min_=np.asarray(self.scaler.data_min_, dtype=float),
                data_max_=np.asarray(self.scaler.data_max_, dtype=float),
                data_range_=np.asarray(self.scaler.data_range_, dtype=float),
                n_features_in_=np.asarray([getattr(self.scaler, 'n_features_in_', 1)]),
            )
            meta = {
                'name': self.name,
                'lookback': self.lookback,
                'is_trained': True,
                'validation': self.last_validation,
            }
            paths['meta'].write_text(json.dumps(meta, indent=2), encoding='utf-8')
            return True
        except Exception as e:
            print(f'Error saving research model: {e}')
            return False

    def load(self) -> bool:
        """Load a previously trained model + scaler. Does not retrain."""
        paths = self._paths()
        if not paths['model'].exists() or not paths['scaler'].exists():
            return False
        try:
            from tensorflow import keras

            # compile=False avoids optimizer deserialize quirks across TF versions.
            self.model = keras.models.load_model(paths['model'], compile=False)
            self.model.compile(optimizer='adam', loss='mse', metrics=['mae'])
            blob = np.load(paths['scaler'])
            scaler = MinMaxScaler(feature_range=(0, 1))
            scaler.min_ = blob['min_']
            scaler.scale_ = blob['scale_']
            scaler.data_min_ = blob['data_min_']
            scaler.data_max_ = blob['data_max_']
            scaler.data_range_ = blob['data_range_']
            scaler.n_features_in_ = int(blob['n_features_in_'][0])
            scaler.feature_range = (0, 1)
            self.scaler = scaler
            if paths['meta'].exists():
                meta = json.loads(paths['meta'].read_text(encoding='utf-8'))
                self.lookback = int(meta.get('lookback', self.lookback))
                self.last_validation = meta.get('validation')
            self.is_trained = True
            return True
        except Exception as e:
            print(f'Error loading research model: {e}')
            self.is_trained = False
            return False

    def _closes(self, historical_data) -> np.ndarray:
        if isinstance(historical_data, pd.DataFrame):
            return historical_data['Close'].values.astype(float).reshape(-1, 1)
        arr = np.asarray(historical_data, dtype=float).reshape(-1, 1)
        return arr

    def walk_forward_validate(
        self,
        historical_data,
        n_splits: int = 3,
        epochs: int = 20,
        batch_size: int = 32,
        min_train: int = 80,
    ) -> Dict[str, Any]:
        """
        Temporal walk-forward validation. Never shuffles.

        Reports model MAE vs naive baseline MAE (tomorrow = today) on each fold.
        """
        prices = self._closes(historical_data).reshape(-1)
        lookback = self.lookback
        folds = temporal_walk_forward_bounds(len(prices), n_splits=n_splits, min_train=min_train)
        if not folds:
            return {
                'ok': False,
                'message': 'Serie demasiado corta para walk-forward temporal.',
                'folds': [],
            }

        fold_rows: List[Dict[str, Any]] = []
        for train_end, test_start, test_end in folds:
            train_prices = prices[:train_end].reshape(-1, 1)
            if len(train_prices) <= lookback + 5:
                continue
            scaler = MinMaxScaler(feature_range=(0, 1))
            scaler.fit(train_prices)
            scaled_train = scaler.transform(train_prices)
            X_tr, y_tr = prepare_sequences(scaled_train, lookback)
            if len(X_tr) < 8:
                continue
            model = self.create_lstm_model(lookback)
            if model is None:
                return {
                    'ok': False,
                    'message': 'TensorFlow no disponible para validación LSTM.',
                    'folds': [],
                }
            X_tr = X_tr.reshape((X_tr.shape[0], X_tr.shape[1], 1))
            model.fit(X_tr, y_tr, epochs=epochs, batch_size=batch_size, verbose=0)

            # Test window: transform with train-only scaler (no refit).
            # Need lookback context from before test_start.
            ctx_start = max(0, test_start - lookback)
            window = prices[ctx_start:test_end].reshape(-1, 1)
            scaled_window = scaler.transform(window)
            # Sequences whose y lands inside [test_start, test_end)
            y_true_px: List[float] = []
            y_hat_px: List[float] = []
            y_naive_px: List[float] = []
            offset = test_start - ctx_start
            for local_i in range(offset, len(scaled_window)):
                abs_i = ctx_start + local_i
                if abs_i < test_start or abs_i >= test_end:
                    continue
                if local_i < lookback:
                    continue
                seq = scaled_window[local_i - lookback : local_i].reshape(1, lookback, 1)
                pred_s = float(model.predict(seq, verbose=0)[0, 0])
                pred_px = float(scaler.inverse_transform([[pred_s]])[0, 0])
                true_px = float(prices[abs_i])
                naive_px = float(prices[abs_i - 1])
                y_true_px.append(true_px)
                y_hat_px.append(pred_px)
                y_naive_px.append(naive_px)

            if not y_true_px:
                continue
            model_mae = mae(y_true_px, y_hat_px)
            baseline_mae = naive_baseline_mae(y_true_px, y_naive_px)
            fold_rows.append({
                'train_end': train_end,
                'test_start': test_start,
                'test_end': test_end,
                'n': len(y_true_px),
                'model_mae': round(model_mae, 6),
                'naive_mae': round(baseline_mae, 6),
                'beat_naive': bool(model_mae < baseline_mae),
            })

        if not fold_rows:
            return {'ok': False, 'message': 'Ningún fold produjo evaluaciones.', 'folds': []}

        avg_model = float(np.mean([f['model_mae'] for f in fold_rows]))
        avg_naive = float(np.mean([f['naive_mae'] for f in fold_rows]))
        result = {
            'ok': True,
            'n_splits': len(fold_rows),
            'folds': fold_rows,
            'avg_model_mae': round(avg_model, 6),
            'avg_naive_mae': round(avg_naive, 6),
            'beat_naive': bool(avg_model < avg_naive),
            'note': (
                'Walk-forward temporal (sin shuffle). '
                'Error reportado vs baseline naive (precio de mañana = precio de hoy). '
                'No es una métrica de producto ni claim de predicción.'
            ),
        }
        self.last_validation = result
        return result

    def train(
        self,
        historical_data,
        epochs: int = 50,
        batch_size: int = 32,
        train_ratio: float = 0.8,
        save: bool = True,
        validate: bool = True,
    ) -> Dict[str, Any]:
        """
        Fit scaler + LSTM on a temporal train slice only, then optionally validate
        walk-forward and persist artifacts under models/artifacts/.
        """
        try:
            prices = self._closes(historical_data).reshape(-1)
            n = len(prices)
            if n < self.lookback + 20:
                self.is_trained = False
                return {'ok': False, 'message': 'Historial insuficiente.'}

            train_end = max(self.lookback + 10, int(n * train_ratio))
            train_end = min(train_end, n - 5)
            train_prices = prices[:train_end].reshape(-1, 1)

            # Scaler fits ONLY on training data — never on the holdout/predict window.
            self.scaler = MinMaxScaler(feature_range=(0, 1))
            self.scaler.fit(train_prices)
            scaled_train = self.scaler.transform(train_prices)
            X, y = prepare_sequences(scaled_train, self.lookback)
            if len(X) < 8:
                self.is_trained = False
                return {'ok': False, 'message': 'Secuencias de entrenamiento insuficientes.'}

            self.model = self.create_lstm_model(self.lookback)
            if self.model is None:
                self.is_trained = False
                return {'ok': False, 'message': 'TensorFlow no disponible.'}

            X = X.reshape((X.shape[0], X.shape[1], 1))
            self.model.fit(X, y, epochs=epochs, batch_size=batch_size, verbose=0)
            self.is_trained = True

            validation = None
            if validate:
                validation = self.walk_forward_validate(
                    prices, n_splits=3, epochs=max(5, epochs // 4), batch_size=batch_size
                )

            if save:
                self.save()

            return {
                'ok': True,
                'train_end': train_end,
                'n': n,
                'saved': bool(save),
                'validation': validation,
            }
        except Exception as e:
            print(f'Error training research model: {e}')
            self.is_trained = False
            return {'ok': False, 'message': str(e)}

    def predict(self, historical_data, days_ahead: int = 7):
        """
        Research-only forward pass. Loads persisted artifacts if needed.
        Never refits the scaler on the predict window.
        """
        try:
            if not self.is_trained or self.model is None or self.scaler is None:
                if not self.load():
                    return None

            prices = self._closes(historical_data)
            if len(prices) < self.lookback:
                return None

            # transform only — scaler already fitted on train
            scaled_prices = self.scaler.transform(prices)
            current_sequence = scaled_prices[-self.lookback :].reshape(1, self.lookback, 1)
            predictions = []
            for _ in range(max(1, days_ahead)):
                next_pred = self.model.predict(current_sequence, verbose=0)
                predictions.append(float(next_pred[0, 0]))
                current_sequence = np.append(
                    current_sequence[0, 1:], [[next_pred[0, 0]]], axis=0
                ).reshape(1, self.lookback, 1)

            out = self.scaler.inverse_transform(np.asarray(predictions).reshape(-1, 1))
            return out.flatten().tolist()
        except Exception as e:
            print(f'Error in research forward pass: {e}')
            return None

    def get_confidence_interval(self, historical_data, predictions, confidence=0.95):
        """Research helper: band around a series from historical return vol."""
        try:
            if isinstance(historical_data, pd.DataFrame):
                returns = historical_data['Close'].pct_change().dropna()
            else:
                closes = np.asarray(historical_data, dtype=float).reshape(-1)
                returns = pd.Series(closes).pct_change().dropna()
            std_error = float(returns.std())
            z_score = 1.96 if confidence == 0.95 else 2.576
            margins = [pred * std_error * z_score for pred in predictions]
            upper = [pred + margin for pred, margin in zip(predictions, margins)]
            lower = [pred - margin for pred, margin in zip(predictions, margins)]
            return lower, predictions, upper
        except Exception as e:
            print(f'Error calculating research band: {e}')
            return predictions, predictions, predictions
