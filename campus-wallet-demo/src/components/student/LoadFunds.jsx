import { Link } from 'react-router-dom';
import { useApi } from '@/hooks/useApi';
import LoadState from '../shared/LoadState';
import SelfTopUp from './SelfTopUp';
import {
    Building2,
    MapPin,
    Clock,
    BadgeCheck,
    ArrowLeft,
    Wallet,
    Receipt,
    AlertCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { formatCurrency } from '../../utils/helpers';

const LoadFunds = () => {
    const summaryQuery = useApi('/wallet/summary');

    if (!summaryQuery.data) return <LoadState {...summaryQuery} />;
    const { balance, selfTopUpEnabled } = summaryQuery.data.summary;

    // Demo mode, switched on in the backend with ALLOW_SELF_TOPUP
    if (selfTopUpEnabled) return <SelfTopUp />;

    const steps = [
        {
            icon: Building2,
            title: 'Visit the BUK Pay Office',
            description: 'Head to the Student Affairs building, Room 105'
        },
        {
            icon: Receipt,
            title: 'Deposit Your Cash',
            description: 'Present your student ID and the cash you want to deposit'
        },
        {
            icon: BadgeCheck,
            title: 'Get Your Receipt',
            description: 'Receive a deposit receipt with a reference number'
        },
        {
            icon: Wallet,
            title: 'Funds Added Instantly',
            description: 'Your BUK Pay balance updates immediately after verification'
        }
    ];

    return (
        <div className="py-6 space-y-6">
            {/* Header */}
            <div className="flex items-center gap-4">
                <Link to="/student/dashboard">
                    <Button variant="ghost" size="icon">
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                </Link>
                <div>
                    <h1 className="text-2xl font-bold">Load Funds</h1>
                    <p className="text-muted-foreground">Add money to your BUK Pay wallet</p>
                </div>
            </div>

            {/* Current Balance Card */}
            <Card className="bg-primary text-primary-foreground">
                <CardContent className="pt-6 pb-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-primary-foreground/70 text-sm">Current Balance</p>
                            <p className="text-3xl font-bold mt-1">{formatCurrency(balance)}</p>
                        </div>
                        <div className="h-14 w-14 rounded-full bg-primary-foreground/10 flex items-center justify-center">
                            <Wallet className="h-7 w-7" />
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Info Card */}
            <Card className="border-amber-200 bg-amber-50">
                <CardContent className="pt-6 pb-6">
                    <div className="flex gap-3">
                        <AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                        <div>
                            <p className="font-medium text-amber-800">In-Person Deposit Required</p>
                            <p className="text-sm text-amber-700 mt-1">
                                For security purposes, funds can only be loaded by visiting the BUK Pay office
                                with physical cash. This ensures the integrity of the campus payment system.
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* How It Works */}
            <Card>
                <CardHeader>
                    <CardTitle className="text-lg">How to Load Funds</CardTitle>
                    <CardDescription>Follow these simple steps</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {steps.map((step, index) => (
                        <div key={index} className="flex items-start gap-4">
                            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                                <step.icon className="h-5 w-5 text-primary" />
                            </div>
                            <div className="flex-1">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded">
                                        Step {index + 1}
                                    </span>
                                </div>
                                <p className="font-medium mt-1">{step.title}</p>
                                <p className="text-sm text-muted-foreground">{step.description}</p>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>

            {/* Office Location */}
            <Card>
                <CardHeader>
                    <CardTitle className="text-lg">BUK Pay Office</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-start gap-3">
                        <MapPin className="h-5 w-5 text-muted-foreground flex-shrink-0 mt-0.5" />
                        <div>
                            <p className="font-medium">Location</p>
                            <p className="text-sm text-muted-foreground">
                                Student Affairs Building, Room 105<br />
                                Bayero University Kano, Main Campus
                            </p>
                        </div>
                    </div>
                    <div className="flex items-start gap-3">
                        <Clock className="h-5 w-5 text-muted-foreground flex-shrink-0 mt-0.5" />
                        <div>
                            <p className="font-medium">Office Hours</p>
                            <p className="text-sm text-muted-foreground">
                                Monday - Friday: 8:00 AM - 4:00 PM<br />
                                Saturday: 9:00 AM - 1:00 PM
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Back to Dashboard */}
            <Link to="/student/dashboard" className="block">
                <Button variant="outline" className="w-full">
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Back to Dashboard
                </Button>
            </Link>
        </div>
    );
};

export default LoadFunds;
