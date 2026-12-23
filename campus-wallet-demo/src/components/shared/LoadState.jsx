import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from './LoadingSpinner';

/** What to show in place of data from useApi that isn't there: a spinner, or the error. */
const LoadState = ({ error, loading, reload }) => (
    <div className="py-12 flex justify-center">
        {error && !loading ? (
            <Alert variant="destructive" className="max-w-md">
                <AlertDescription className="flex items-center justify-between gap-4">
                    {error.message}
                    <Button variant="outline" size="sm" onClick={reload}>Try again</Button>
                </AlertDescription>
            </Alert>
        ) : (
            <LoadingSpinner size="large" className="text-primary" />
        )}
    </div>
);

export default LoadState;
