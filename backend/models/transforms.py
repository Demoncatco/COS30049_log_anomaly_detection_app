"""Transforms used inside saved models. Kept here, not in train_classifiers.py, so pickled
models can load elsewhere: add model/src/models to sys.path before joblib.load()."""
import numpy as np

def signed_log1p(x):
    """log1p that keeps the sign (lifecycle residuals can be negative)."""
    return np.sign(x) * np.log1p(np.abs(x))