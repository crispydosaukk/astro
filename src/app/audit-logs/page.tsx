'use client';

import React from 'react';
import AppLayout from '@/components/AppLayout';
import AdminAuditLogsTracker from '@/app/admin-panel/components/AdminAuditLogsTracker';

export default function AuditLogsPage() {
  return (
    <AppLayout>
      <div className="space-y-6">
        <AdminAuditLogsTracker
          defaultSource="all"
          title="Platform & AI Agent Audit Logs"
          subtitle="Real-time IST audit log across AI Agent Dashboard, Enrolment & Probation, Admin Panel, App Dynamic CMS, and Mobile App."
        />
      </div>
    </AppLayout>
  );
}
