import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Download, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCurrency } from '../../utils/helpers';

const quickAmounts = [1000, 2000, 5000, 10000];

const LoadFunds = () => {
    const navigate = useNavigate();
    const { currentUser } = useAuth();
    const { showNotification } = useNotification();
    const [loading, setLoading] = useState(false);
    const [amount, setAmount] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            await api.post('/wallet/load', { amount: parseFloat(amount) });
            showNotification('success', `Successfully loaded ${formatCurrency(parseFloat(amount))}`);
            navigate('/student/dashboard');
        } catch (error) {
            showNotification('error', error.message);
            setLoading(false);
        }
    };

    return (
        <div className="py-6">
            <div className="flex items-center gap-3 sm:gap-4 mb-6">
                <Button variant="ghost" size="icon" aria-label="Back" onClick={() => navigate('/student/dashboard')}>
                    <ArrowLeft className="h-5 w-5" />
                </Button>
                <div>
                    <h1 className="text-lg sm:text-xl font-bold">Load Funds</h1>
                    <p className="text-xs sm:text-sm text-muted-foreground">Simulated bank transfer (demo)</p>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                    <label className="text-sm font-medium" htmlFor="amount">Amount</label>
                    <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl text-muted-foreground">₦</span>
                        <Input
                            id="amount"
                            type="number"
                            min="100"
                            step="0.01"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            placeholder="0.00"
                            className="text-2xl font-bold pl-10 h-14 text-center"
                        />
                    </div>
                    <p className="text-sm text-muted-foreground">Balance: {formatCurrency(currentUser?.walletBalance || 0)}</p>
                </div>

                <div className="grid grid-cols-4 gap-2">
                    {quickAmounts.map((amt) => (
                        <Button
                            key={amt}
                            type="button"
                            size="sm"
                            variant={amount === amt.toString() ? 'default' : 'outline'}
                            onClick={() => setAmount(amt.toString())}
                        >
                            ₦{amt / 1000}k
                        </Button>
                    ))}
                </div>

                <Button type="submit" disabled={loading || !amount} className="w-full h-12">
                    {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                    {loading ? 'Processing...' : 'Load Funds'}
                </Button>
            </form>
        </div>
    );
};

export default LoadFunds;
