"""Detectors fitted on normal sessions only. Add model/src/models to sys.path before joblib.load().

NGramNextEvent: DeepLog's N-gram baseline (Du et al., 2017, Sec. 3.1.1) with its top-g rule, plus
back-off to shorter contexts and start/end markers (so a session that stops early is caught).

PCAResidual: Xu et al. (2009, Sec. 5). TF-IDF weighted counts, 95% variance subspace, Q-statistic
threshold at alpha = 0.001. weighting="raw" skips TF-IDF. IDF uses normal training sessions only.

ParameterGaussian: DeepLog's parameter-value idea (Sec. 3.2), simplified. One Gaussian per numeric
value; a session is flagged if any value is outside the 99.9% interval (|z| > 3.29).
"""
from collections import Counter, defaultdict

import numpy as np
from sklearn.decomposition import PCA

START, END = "<s>", "</s>"
UNSEEN_RANK = 99  # rank given to an event that never followed this context in training
SEED = 42
Q_ALPHA_Z = 3.0902  # standard normal quantile for alpha = 0.001 (Xu et al., 2009)


class NGramNextEvent:
    def __init__(self, history: int = 10, top_g: int = 9):
        self.history = history  # h events of context used to predict the next one
        self.top_g = top_g      # g a next event outside the top g predictions is an anomaly
        self.counts = None

    def _tokens(self, seq):
        return [START] * self.history + list(seq) + [END]

    def fit(self, sequences):
        """sequences: iterable of event-ID lists from NORMAL sessions only."""
        counts = defaultdict(Counter)
        for seq, weight in Counter(tuple(s) for s in sequences).items():
            toks = self._tokens(seq)
            for i in range(self.history, len(toks)):
                for k in range(1, self.history + 1):  # every context length, for back-off
                    counts[tuple(toks[i - k:i])][toks[i]] += weight
        self.counts = dict(counts)
        return self

    def worst_rank(self, seq) -> int:
        """Worst rank of any actual next event among the model's predictions (1 = most likely)."""
        toks = self._tokens(seq)
        worst = 0
        for i in range(self.history, len(toks)):
            for k in range(self.history, 0, -1):  # longest known context first
                ctx = toks[i - k:i]
                nxt = self.counts.get(tuple(ctx))
                if nxt is not None:
                    break
            if nxt is None or toks[i] not in nxt:
                return UNSEEN_RANK
            worst = max(worst, 1 + sum(1 for c in nxt.values() if c > nxt[toks[i]]))
        return worst

    def first_surprise(self, seq):
        """(position, context, actual event, expected events) of the first out-of-top-g event, or None.
        Used for error analysis and, later, to explain a flag on the dashboard."""
        toks = self._tokens(seq)
        for i in range(self.history, len(toks)):
            for k in range(self.history, 0, -1):
                nxt = self.counts.get(tuple(toks[i - k:i]))
                if nxt is not None:
                    break
            rank = UNSEEN_RANK if nxt is None or toks[i] not in nxt else \
                1 + sum(1 for c in nxt.values() if c > nxt[toks[i]])
            if rank > self.top_g:
                expected = [e for e, _ in (nxt or Counter()).most_common(self.top_g)]
                return i - self.history, toks[i - k:i], toks[i], expected
        return None

    def predict(self, sequences):
        """1 = anomaly, 0 = normal. Identical sequences are scored once."""
        cache = {}
        out = []
        for s in sequences:
            key = tuple(s)
            if key not in cache:
                cache[key] = int(self.worst_rank(key) > self.top_g)
            out.append(cache[key])
        return out


class PCAResidual:
    """Normal-subspace detector: squared prediction error (SPE) above the Q-statistic threshold."""
    def __init__(self, variance=0.95, weighting="tfidf"):
        if weighting not in ("tfidf", "raw"):
            raise ValueError("weighting must be 'tfidf' or 'raw'")
        self.variance = variance
        self.weighting = weighting

    def _weight(self, X):
        X = np.asarray(X, dtype=float)
        if self.weighting == "raw":
            return X
        W = X * self.idf  
        norms = np.linalg.norm(W, axis=1, keepdims=True)
        return W / np.where(norms == 0, 1, norms)  # unit length per session

    def fit(self, X):
        X = np.asarray(X, dtype=float)
        df = (X > 0).sum(axis=0)
        self.idf = np.log(len(X) / np.maximum(df, 1))
        Z = self._weight(X)
        full = PCA(random_state=SEED).fit(Z)
        k = int(np.searchsorted(np.cumsum(full.explained_variance_ratio_), self.variance) + 1)
        self.pca = PCA(n_components=k, random_state=SEED).fit(Z)
        lam = full.explained_variance_[k:]  # variance left in the residual subspace
        t1, t2, t3 = lam.sum(), (lam ** 2).sum(), (lam ** 3).sum()
        h0 = 1 - 2 * t1 * t3 / (3 * t2 ** 2)
        self.threshold = t1 * (Q_ALPHA_Z * np.sqrt(2 * t2 * h0 ** 2) / t1 + 1
                               + t2 * h0 * (h0 - 1) / t1 ** 2) ** (1 / h0)
        return self

    def spe(self, X):
        Z = self._weight(X)
        return ((Z - self.pca.inverse_transform(self.pca.transform(Z))) ** 2).sum(axis=1)

    def predict(self, X):
        return (self.spe(X) > self.threshold).astype(int)


class ParameterGaussian:
    """Flags sessions whose numeric values are improbable under Gaussians fitted to normal sessions."""
    def __init__(self, z_threshold=3.29):
        self.z_threshold = z_threshold

    def fit(self, frame):
        self.columns = list(frame.columns)
        self.mean = frame.mean().to_numpy()
        self.std = frame.std(ddof=0).replace(0, np.nan).to_numpy()  # constant columns are never flagged
        return self

    def z_scores(self, frame):
        return (frame[self.columns].to_numpy(dtype=float) - self.mean) / self.std

    def predict(self, frame):
        """1 = anomaly, 0 = normal. Missing values are ignored."""
        z = np.nan_to_num(np.abs(self.z_scores(frame)), nan=0.0)
        return (z > self.z_threshold).any(axis=1).astype(int)

    def explain(self, frame):
        """(column, z-score) of the most extreme value in each session."""
        z = np.nan_to_num(self.z_scores(frame), nan=0.0)
        worst = np.abs(z).argmax(axis=1)
        return [(self.columns[j], z[i, j]) for i, j in enumerate(worst)]