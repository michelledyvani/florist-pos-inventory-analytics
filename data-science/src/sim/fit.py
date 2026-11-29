import numpy as np
from scipy.optimize import milp, LinearConstraint, Bounds

def fit_matrix(row_t, col_t, seed, lb=None, ub=None, step=1):
    """Matriks bilangan bulat (kelipatan `step`) dengan jumlah baris/kolom tepat = target,
    paling dekat (L1) dengan matriks seed. Dipakai untuk mencocokkan agregat notebook."""
    R, C = len(row_t), len(col_t)
    seed = np.asarray(seed, float)
    seed = seed / seed.sum() * (sum(row_t) / step) if seed.sum() else seed
    n = R * C
    lb = np.zeros((R, C)) if lb is None else np.asarray(lb, float) / step
    ub = np.full((R, C), 1e9) if ub is None else np.asarray(ub, float) / step
    # variabel: x (n) lalu d (n); min sum d, d >= |x - seed|
    c = np.r_[np.zeros(n), np.ones(n)]
    A, lo, hi = [], [], []
    for i in range(R):
        a = np.zeros(2 * n); a[i * C:(i + 1) * C] = 1; A.append(a); lo.append(row_t[i] / step); hi.append(row_t[i] / step)
    for j in range(C):
        a = np.zeros(2 * n); a[j:n:C] = 1; A.append(a); lo.append(col_t[j] / step); hi.append(col_t[j] / step)
    for k in range(n):
        a = np.zeros(2 * n); a[k] = 1; a[n + k] = -1; A.append(a); lo.append(-np.inf); hi.append(seed.flat[k])
        a = np.zeros(2 * n); a[k] = -1; a[n + k] = -1; A.append(a); lo.append(-np.inf); hi.append(-seed.flat[k])
    res = milp(c, constraints=LinearConstraint(np.array(A), lo, hi),
               integrality=np.r_[np.ones(n), np.zeros(n)],
               bounds=Bounds(np.r_[lb.ravel(), np.zeros(n)], np.r_[ub.ravel(), np.full(n, 1e12)]))
    if res.x is None:
        raise RuntimeError("fit_matrix infeasible: " + str(res.message))
    return (np.rint(res.x[:n]).reshape(R, C) * step).astype(int)
