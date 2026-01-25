import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Eye, EyeOff, Loader2, User, Store, Shield, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';

const Login = () => {
    const navigate = useNavigate();
    const { login, register, loading } = useAuth();

    const [mode, setMode] = useState('login'); // 'login' or 'signup'
    const [activeTab, setActiveTab] = useState('student');
    const [userId, setUserId] = useState('');
    const [pin, setPin] = useState('');
    const [showPin, setShowPin] = useState(false);
    const [error, setError] = useState('');

    // Signup fields
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [confirmPin, setConfirmPin] = useState('');
    // Merchant fields
    const [businessName, setBusinessName] = useState('');
    const [businessType, setBusinessType] = useState('');
    const [location, setLocation] = useState('');

    const demoCredentials = {
        student: [
            { id: 'STU001', name: 'Amatullah Isah' },
            { id: 'STU002', name: 'Chidinma Okonkwo' },
        ],
        merchant: [
            { id: 'MER001', name: 'Campus Cafeteria' },
            { id: 'MER002', name: 'Campus Bookstore' },
        ],
        admin: [
            { id: 'ADM001', name: 'System Admin' },
        ],
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');

        if (!userId || !pin) {
            setError('Please enter your ID and PIN');
            return;
        }

        const result = await login(userId, pin);

        if (result.success) {
            const redirectPath = {
                student: '/student/dashboard',
                merchant: '/merchant/dashboard',
                admin: '/admin/dashboard',
            };
            navigate(redirectPath[result.user.role] || '/');
        } else {
            setError(result.error);
        }
    };

    const handleSignup = async (e) => {
        e.preventDefault();
        setError('');

        // Validation
        if (!userId || !name || !email || !phone || !pin) {
            setError('Please fill in all required fields');
            return;
        }

        if (pin.length !== 4 || !/^\d+$/.test(pin)) {
            setError('PIN must be exactly 4 digits');
            return;
        }

        if (pin !== confirmPin) {
            setError('PINs do not match');
            return;
        }

        if (!email.includes('@')) {
            setError('Please enter a valid email address');
            return;
        }

        if (activeTab === 'merchant' && !businessName) {
            setError('Business name is required for merchants');
            return;
        }

        const userData = {
            studentId: userId.toUpperCase(),
            name,
            email,
            phone,
            pin,
            role: activeTab,
            ...(activeTab === 'merchant' && {
                businessName,
                businessType,
                location
            })
        };

        const result = await register(userData);

        if (result.success) {
            const redirectPath = {
                student: '/student/dashboard',
                merchant: '/merchant/dashboard',
                admin: '/admin/dashboard',
            };
            navigate(redirectPath[result.user.role] || '/');
        } else {
            setError(result.error);
        }
    };

    const fillDemoCredentials = (id) => {
        setUserId(id);
        setPin('1234');
        setError('');
    };

    const resetForm = () => {
        setUserId('');
        setPin('');
        setName('');
        setEmail('');
        setPhone('');
        setConfirmPin('');
        setBusinessName('');
        setBusinessType('');
        setLocation('');
        setError('');
    };

    const toggleMode = () => {
        resetForm();
        setMode(mode === 'login' ? 'signup' : 'login');
    };

    const tabIcons = {
        student: User,
        merchant: Store,
        admin: Shield,
    };

    const renderLoginForm = (role) => (
        <form onSubmit={handleLogin} className="space-y-4">
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}

            <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="userId">
                    {role === 'student' ? 'Student ID' : role === 'merchant' ? 'Merchant ID' : 'Admin ID'}
                </label>
                <Input
                    id="userId"
                    placeholder={`Enter your ${role} ID`}
                    value={userId}
                    onChange={(e) => setUserId(e.target.value.toUpperCase())}
                    className="uppercase"
                />
            </div>

            <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="pin">
                    PIN
                </label>
                <div className="relative">
                    <Input
                        id="pin"
                        type={showPin ? 'text' : 'password'}
                        placeholder="Enter 4-digit PIN"
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        maxLength={4}
                        className="pr-10"
                    />
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                        onClick={() => setShowPin(!showPin)}
                    >
                        {showPin ? <EyeOff className="h-4 w-4 text-muted-foreground" /> : <Eye className="h-4 w-4 text-muted-foreground" />}
                    </Button>
                </div>
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (
                    <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Signing in...
                    </>
                ) : (
                    'Sign In'
                )}
            </Button>

            {/* Demo Credentials */}
            <div className="pt-4 border-t">
                <p className="text-sm text-muted-foreground text-center mb-3">
                    Demo Credentials
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                    {demoCredentials[role].map((cred) => (
                        <Button
                            key={cred.id}
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => fillDemoCredentials(cred.id)}
                            className="text-xs"
                        >
                            {cred.id} ({cred.name})
                        </Button>
                    ))}
                </div>
            </div>

            {role !== 'admin' && (
                <div className="text-center pt-2">
                    <Button type="button" variant="link" onClick={toggleMode} className="text-sm">
                        Don&apos;t have an account? Sign up
                    </Button>
                </div>
            )}
        </form>
    );

    const renderSignupForm = (role) => (
        <form onSubmit={handleSignup} className="space-y-4">
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}

            <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                    <label className="text-sm font-medium" htmlFor="signupId">
                        {role === 'student' ? 'Student ID' : 'Merchant ID'}
                    </label>
                    <Input
                        id="signupId"
                        placeholder={role === 'student' ? 'STU001' : 'MER001'}
                        value={userId}
                        onChange={(e) => setUserId(e.target.value.toUpperCase())}
                        className="uppercase"
                        required
                    />
                </div>

                <div className="space-y-2">
                    <label className="text-sm font-medium" htmlFor="name">
                        Full Name
                    </label>
                    <Input
                        id="name"
                        placeholder="Your name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                    />
                </div>
            </div>

            <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="email">
                    Email Address
                </label>
                <Input
                    id="email"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                />
            </div>

            <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="phone">
                    Phone Number
                </label>
                <Input
                    id="phone"
                    placeholder="080XXXXXXXX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                />
            </div>

            {role === 'merchant' && (
                <>
                    <div className="space-y-2">
                        <label className="text-sm font-medium" htmlFor="businessName">
                            Business Name
                        </label>
                        <Input
                            id="businessName"
                            placeholder="Your Business Name"
                            value={businessName}
                            onChange={(e) => setBusinessName(e.target.value)}
                            required
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-2">
                            <label className="text-sm font-medium" htmlFor="businessType">
                                Business Type
                            </label>
                            <Input
                                id="businessType"
                                placeholder="e.g., Food & Beverage"
                                value={businessType}
                                onChange={(e) => setBusinessType(e.target.value)}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium" htmlFor="location">
                                Location
                            </label>
                            <Input
                                id="location"
                                placeholder="Campus location"
                                value={location}
                                onChange={(e) => setLocation(e.target.value)}
                            />
                        </div>
                    </div>
                </>
            )}

            <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                    <label className="text-sm font-medium" htmlFor="signupPin">
                        Create PIN
                    </label>
                    <Input
                        id="signupPin"
                        type={showPin ? 'text' : 'password'}
                        placeholder="4 digits"
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        maxLength={4}
                        required
                    />
                </div>
                <div className="space-y-2">
                    <label className="text-sm font-medium" htmlFor="confirmPin">
                        Confirm PIN
                    </label>
                    <Input
                        id="confirmPin"
                        type={showPin ? 'text' : 'password'}
                        placeholder="4 digits"
                        value={confirmPin}
                        onChange={(e) => setConfirmPin(e.target.value)}
                        maxLength={4}
                        required
                    />
                </div>
            </div>

            <div className="flex items-center gap-2">
                <input
                    type="checkbox"
                    id="showPinCheck"
                    checked={showPin}
                    onChange={(e) => setShowPin(e.target.checked)}
                    className="rounded"
                />
                <label htmlFor="showPinCheck" className="text-sm text-muted-foreground">
                    Show PIN
                </label>
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (
                    <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Creating account...
                    </>
                ) : (
                    'Create Account'
                )}
            </Button>

            <div className="text-center">
                <Button type="button" variant="link" onClick={toggleMode} className="text-sm">
                    <ArrowLeft className="h-4 w-4 mr-1" />
                    Back to login
                </Button>
            </div>
        </form>
    );

    return (
        <div className="min-h-screen flex items-center justify-center bg-muted/40 p-4">
            <div className="w-full max-w-md">
                {/* Logo */}
                <div className="flex flex-col items-center mb-8">
                    <img src="/Logo.png" alt="BUK Pay" className="h-16 w-16 rounded-xl mb-4 object-contain" />
                    <h1 className="text-2xl font-bold">BUK Pay</h1>
                    <p className="text-muted-foreground">
                        {mode === 'login' ? 'Sign in to your account' : 'Create a new account'}
                    </p>
                </div>

                <Card>
                    <CardHeader className="space-y-1 pb-4">
                        <CardTitle className="text-xl text-center">
                            {mode === 'login' ? 'Welcome back' : 'Get started'}
                        </CardTitle>
                        <CardDescription className="text-center">
                            {mode === 'login'
                                ? 'Choose your account type and enter your credentials'
                                : 'Fill in your details to create an account'}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Tabs value={activeTab} onValueChange={(val) => { setActiveTab(val); setError(''); }} className="w-full">
                            <TabsList className={`grid w-full mb-6 ${mode === 'signup' ? 'grid-cols-2' : 'grid-cols-3'}`}>
                                {Object.entries(tabIcons)
                                    .filter(([key]) => mode === 'login' || key !== 'admin')
                                    .map(([key, Icon]) => (
                                        <TabsTrigger key={key} value={key} className="capitalize gap-2">
                                            <Icon className="h-4 w-4" />
                                            <span className="hidden sm:inline">{key}</span>
                                        </TabsTrigger>
                                    ))}
                            </TabsList>

                            {['student', 'merchant', 'admin']
                                .filter(role => mode === 'login' || role !== 'admin')
                                .map((role) => (
                                    <TabsContent key={role} value={role}>
                                        {mode === 'login' ? renderLoginForm(role) : renderSignupForm(role)}
                                    </TabsContent>
                                ))}
                        </Tabs>
                    </CardContent>
                </Card>

                {mode === 'login' && (
                    <p className="text-center text-sm text-muted-foreground mt-6">
                        Demo PIN for all accounts: <code className="bg-muted px-1.5 py-0.5 rounded">1234</code>
                    </p>
                )}
            </div>
        </div>
    );
};

export default Login;
