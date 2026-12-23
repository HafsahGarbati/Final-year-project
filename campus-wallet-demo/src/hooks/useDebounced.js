import { useEffect, useState } from 'react';

/** `value`, but only once it has stopped changing, so typing doesn't send a request per key. */
export const useDebounced = (value, ms = 300) => {
    const [settled, setSettled] = useState(value);

    useEffect(() => {
        const timer = setTimeout(() => setSettled(value), ms);
        return () => clearTimeout(timer);
    }, [value, ms]);

    return settled;
};
