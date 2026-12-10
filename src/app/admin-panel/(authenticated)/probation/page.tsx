import React from 'react';
import AppLayout from '@/components/AppLayout';
import AdminContent from '../../components/AdminContent';

export default function AdminProbationPage() {
  return (
    <AppLayout>
      <AdminContent activeTab="tab-probation" />
    </AppLayout>
  );
}
