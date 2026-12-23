import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';

/**
 * Load `path` from the backend, and again whenever it changes.
 * Pass null to load nothing. While reloading, `data` keeps its previous value.
 */
export const useApi = (path) => {
    const [version, setVersion] = useState(0);
    const [result, setResult] = useState({ key: null, data: null, error: null });
    const key = path && `${version}:${path}`;

    useEffect(() => {
        if (!key) return;
        let current = true;
        api.get(path).then(
            (data) => current && setResult({ key, data, error: null }),
            (error) => current && setResult({ key, data: null, error })
        );
        return () => { current = false; };
    }, [key, path]);

    const reload = useCallback(() => setVersion(v => v + 1), []);

    return {
        data: result.data,
        error: result.error,
        loading: !!key && result.key !== key,
        reload
    };
};
