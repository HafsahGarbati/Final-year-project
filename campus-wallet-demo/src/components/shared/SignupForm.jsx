import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';

const FIELDS = [
    { name: 'name', label: 'Full Name', placeholder: 'Your name', maxLength: 100 },
    { name: 'email', label: 'Email Address', type: 'email', placeholder: 'you@example.com', maxLength: 100 },
    { name: 'phone', label: 'Phone Number', type: 'tel', placeholder: '080XXXXXXXX', maxLength: 20 }
];
const MERCHANT_FIELDS = [
    { name: 'businessName', label: 'Business Name', placeholder: 'Your business name', maxLength: 100 },
    { name: 'businessType', label: 'Business Type (optional)', placeholder: 'e.g., Food & Beverage', maxLength: 50, required: false },
    { name: 'location', label: 'Location (optional)', placeholder: 'Campus location', maxLength: 200, required: false }
];
const PIN_FIELDS = [
    { name: 'pin', label: 'Create PIN' },
    { name: 'confirmPin', label: 'Confirm PIN' }
].map(field => ({
    ...field,
    type: 'password',
    inputMode: 'numeric',
    autoComplete: 'new-password',
    placeholder: '4 digits',
    maxLength: 4,
    pattern: '[0-9]{4}',
    title: '4 digits'
}));

/** `role` is student or merchant. `onDone(message)` returns to the login form. */
const SignupForm = ({ role, onDone }) => {
    const navigate = useNavigate();
    const { register } = useAuth();
    const [values, setValues] = useState({});
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const fields = [
        {
            name: 'studentId',
            label: role === 'student' ? 'Student ID' : 'Merchant ID',
            placeholder: `Choose your ${role} ID`,
            maxLength: 20,
            className: 'uppercase'
        },
        ...FIELDS,
        ...(role === 'merchant' ? MERCHANT_FIELDS : [])
    ];

    const handleSubmit = async (e) => {
        e.preventDefault();
        const { confirmPin, ...details } = values;
        if (details.pin !== confirmPin) {
            setError('PINs do not match');
            return;
        }

        setError('');
        setLoading(true);
        const result = await register({ ...details, role });
        setLoading(false);

        if (!result.success) setError(result.error);
        else if (result.signedIn) navigate('/student/dashboard');
        else onDone(result.message);
    };

    const renderField = ({ name, label, ...props }) => (
        <div key={name} className="space-y-2">
            <label className="text-sm font-medium" htmlFor={`signup-${name}`}>{label}</label>
            <Input
                id={`signup-${name}`}
                value={values[name] || ''}
                onChange={(e) => setValues({ ...values, [name]: e.target.value })}
                required
                {...props}
            />
        </div>
    );

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}

            {role === 'merchant' && (
                <p className="text-sm text-muted-foreground">
                    An administrator must activate your account before you can sign in.
                </p>
            )}

            {fields.map(renderField)}
            <div className="grid grid-cols-2 gap-3">{PIN_FIELDS.map(renderField)}</div>

            <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {loading ? 'Creating account...' : 'Create Account'}
            </Button>

            <div className="text-center">
                <Button type="button" variant="link" onClick={() => onDone('')}>
                    <ArrowLeft className="h-4 w-4 mr-1" />
                    Back to login
                </Button>
            </div>
        </form>
    );
};

export default SignupForm;
