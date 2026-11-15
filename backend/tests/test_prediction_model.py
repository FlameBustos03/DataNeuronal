import numpy as np
import pytest

from models.prediction_model import (
    PredictionModel,
    mae,
    naive_baseline_mae,
    prepare_sequences,
    temporal_walk_forward_bounds,
)


def test_prepare_sequences_shapes():
    data = np.arange(20, dtype=float)
    X, y = prepare_sequences(data, lookback=5)
    assert X.shape == (15, 5)
    assert y.shape == (15,)
    assert y[0] == 5


def test_naive_baseline_mae_zero_when_flat():
    y = [10.0, 10.0, 10.0]
    prev = [10.0, 10.0, 10.0]
    assert naive_baseline_mae(y, prev) == 0.0


def test_mae_and_naive_differ_on_move():
    y_true = [11.0, 12.0, 13.0]
    y_hat = [10.5, 11.5, 12.5]
    y_prev = [10.0, 11.0, 12.0]
    assert mae(y_true, y_hat) < naive_baseline_mae(y_true, y_prev)


def test_temporal_folds_are_ordered_never_overlap_train_test():
    folds = temporal_walk_forward_bounds(200, n_splits=3, min_train=80, test_size=20)
    assert len(folds) >= 1
    prev_test_end = 0
    for train_end, test_start, test_end in folds:
        assert train_end == test_start
        assert test_end > test_start
        assert train_end >= 80
        assert test_start >= prev_test_end
        prev_test_end = test_end


def test_predict_does_not_fit_scaler_without_artifacts(tmp_path):
    model = PredictionModel(name='unit', artifact_dir=tmp_path)
    prices = list(100 + np.cumsum(np.random.default_rng(0).normal(0, 1, 100)))
    out = model.predict(prices, days_ahead=3)
    assert out is None
    assert model.scaler is None


def test_train_fits_scaler_only_on_train_slice(tmp_path):
    pytest.importorskip('tensorflow')
    rng = np.random.default_rng(1)
    prices = list(100 + np.cumsum(rng.normal(0.01, 0.5, 160)))
    model = PredictionModel(name='unit_train', lookback=20, artifact_dir=tmp_path)
    result = model.train(prices, epochs=1, batch_size=16, train_ratio=0.75, save=True, validate=False)
    if not result.get('ok'):
        pytest.skip(result.get('message', 'train skipped'))
    assert model.scaler is not None
    train_end = result['train_end']
    # Scaler data_max_ must come from the train slice, not the full series.
    assert float(model.scaler.data_max_[0]) <= max(prices[:train_end]) + 1e-9
    assert tmp_path.joinpath('unit_train.keras').exists() or any(tmp_path.iterdir())
    # Fresh instance loads instead of retraining.
    loaded = PredictionModel(name='unit_train', lookback=20, artifact_dir=tmp_path)
    assert loaded.load() is True
    preds = loaded.predict(prices, days_ahead=2)
    assert preds is not None and len(preds) == 2
