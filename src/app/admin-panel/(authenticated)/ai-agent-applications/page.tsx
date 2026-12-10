import React from 'react';
import AppLayout from '@/components/AppLayout';
import AdminContent from '../../components/AdminContent';

export default function AdminAIAgentApplicationsPage() {
  return (
    <AppLayout>
      <AdminContent activeTab="tab-ai-agent-applications" />
    </AppLayout>
  );
}
