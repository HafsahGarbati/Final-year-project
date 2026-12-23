import { useState } from 'react';
import { useApi } from '@/hooks/useApi';
import { api, toTransaction, withQuery } from '@/lib/api';
import LoadState from '../shared/LoadState';
import { useNotification } from '../../context/NotificationContext';
import {
    DollarSign,
    Shield,
    Database,
    Download,
    Loader2
} from 'lucide-react';
import { downloadCsv, formatCurrency } from '../../utils/helpers';

const SystemSettings = () => {
    const { showNotification } = useNotification();

    const query = useApi('/admin/settings');
    const [exporting, setExporting] = useState(false);

    if (!query.data) return <LoadState {...query} />;
    const { settings } = query.data;

    // Saved when the field loses focus, so half-typed values never apply
    const handleSettingBlur = async (key, input) => {
        const value = parseFloat(input.value);
        if (value === settings[key]) return;

        try {
            if (Number.isNaN(value)) throw new Error('Enter a number');
            await api.put('/admin/settings', { [key]: value });
            showNotification('success', 'Setting updated');
            query.reload();
        } catch (error) {
            input.value = settings[key];
            showNotification('error', error.message);
        }
    };

    const handleExport = async () => {
        setExporting(true);
        try {
            const transactions = new Map(); // by ID: new ones arriving mid-export shift the pages
            for (let page = 1, pages = 1; page <= pages; page++) {
                const data = await api.get(withQuery('/admin/transactions', { page, limit: 100 }));
                data.transactions.forEach(t => transactions.set(t.id, toTransaction(t)));
                pages = data.pagination.totalPages;
            }
            downloadCsv(`transactions-${new Date().toISOString().slice(0, 10)}.csv`, [
                ['Reference', 'Date', 'From', 'To', 'Type', 'Status', 'Amount', 'Fee', 'Description'],
                ...[...transactions.values()].map(t =>
                    [t.ref, t.timestamp, t.senderName, t.receiverName, t.type, t.status, t.amount, t.fee, t.description])
            ]);
        } catch (error) {
            showNotification('error', error.message);
        } finally {
            setExporting(false);
        }
    };

    const settingSections = [
        {
            title: 'Transaction Limits',
            icon: DollarSign,
            settings: [
                {
                    key: 'minTransaction',
                    label: 'Minimum Transaction',
                    type: 'currency',
                    value: settings.minTransaction,
                },
                {
                    key: 'maxTransaction',
                    label: 'Maximum Transaction',
                    type: 'currency',
                    value: settings.maxTransaction,
                },
                {
                    key: 'defaultDailyLimit',
                    label: 'Daily Limit for New Users',
                    type: 'currency',
                    value: settings.defaultDailyLimit,
                },
            ],
        },
        {
            title: 'Merchant Settings',
            icon: Shield,
            settings: [
                {
                    key: 'merchantCommission',
                    label: 'Commission for New Merchants',
                    type: 'percentage',
                    value: settings.merchantCommission,
                },
            ],
        },
    ];

    return (
        <div className="min-h-screen bg-gray-50 pb-8">
            <div className="max-w-3xl mx-auto px-4 py-6">
                {/* Header */}
                <div className="mb-6">
                    <h1 className="text-2xl font-bold text-gray-800">System Settings</h1>
                    <p className="text-gray-500">Configure platform settings</p>
                </div>

                {/* Settings Sections */}
                {settingSections.map((section, idx) => (
                    <div key={idx} className="bg-white rounded-xl border border-gray-100 mb-6">
                        <div className="flex items-center gap-3 p-4 border-b border-gray-100">
                            <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                                <section.icon className="w-5 h-5 text-blue-600" />
                            </div>
                            <h2 className="font-semibold text-gray-800">{section.title}</h2>
                        </div>
                        <div className="p-4 space-y-4">
                            {section.settings.map((setting) => (
                                <div key={setting.key} className="flex items-center justify-between">
                                    <div>
                                        <p className="font-medium text-gray-800">{setting.label}</p>
                                        <p className="text-sm text-gray-500">
                                            {setting.type === 'currency' && formatCurrency(setting.value)}
                                            {setting.type === 'percentage' && `${setting.value}%`}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            key={setting.value}
                                            defaultValue={setting.value}
                                            onBlur={(e) => handleSettingBlur(setting.key, e.target)}
                                            className="w-32 input-field text-right"
                                            step={setting.type === 'percentage' ? 0.1 : 100}
                                        />
                                        <span className="text-gray-500">
                                            {setting.type === 'currency' ? '₦' : '%'}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}

                {/* Data Management */}
                <div className="bg-white rounded-xl border border-gray-100 mb-6">
                    <div className="flex items-center gap-3 p-4 border-b border-gray-100">
                        <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                            <Database className="w-5 h-5 text-purple-600" />
                        </div>
                        <h2 className="font-semibold text-gray-800">Data Management</h2>
                    </div>
                    <div className="p-4 space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="font-medium text-gray-800">Export Transactions</p>
                                <p className="text-sm text-gray-500">Download every transaction as a CSV file</p>
                            </div>
                            <button
                                onClick={handleExport}
                                disabled={exporting}
                                className="btn-secondary flex items-center gap-2"
                            >
                                {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                                Export
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SystemSettings;
