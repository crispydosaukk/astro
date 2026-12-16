import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';

export async function POST(req: Request) {
  try {
    const { consultationId, minutes } = await req.json();
    const safeMinutes = Math.max(1, Math.min(60, Math.round(Number(minutes) || 1)));

    if (!consultationId) {
      return NextResponse.json({ error: 'Missing consultation ID' }, { status: 400 });
    }

    const consultationRef = adminDb.collection('consultations').doc(consultationId);

    // We run a transaction to securely deduct balance (supports 1 or multi-minute catch-up on iOS/Android)
    let remainingBalance = 0;

    await adminDb.runTransaction(async (transaction: any) => {
      const consultationDoc = await transaction.get(consultationRef);

      if (!consultationDoc.exists) {
        throw new Error('Consultation not found');
      }

      const consultationData = consultationDoc.data();
      const customerId = consultationData?.customerId;
      const pricePerMin = Number(consultationData?.price || consultationData?.ratePerMin || 0);
      const transactionId = consultationData?.transactionId;

      if (!customerId) {
        throw new Error('Invalid consultation data');
      }

      const userRef = adminDb.collection('users').doc(customerId);
      const userDoc = await transaction.get(userRef);

      if (!userDoc.exists) {
        throw new Error('Customer not found');
      }

      const userData = userDoc.data();
      const currentBalance = Number(userData?.walletBalance || 0);
      const totalCharge = Number((pricePerMin * safeMinutes).toFixed(2));

      if (currentBalance < totalCharge) {
        throw new Error('Insufficient balance');
      }

      // Deduct balance
      remainingBalance = Number((currentBalance - totalCharge).toFixed(2));
      transaction.update(userRef, {
        walletBalance: remainingBalance,
      });

      const currentBilledMins = Number(consultationData?.billedMinutes || 1);
      const nextBilledMins = currentBilledMins + safeMinutes;
      const newTotalAmount = Number(((consultationData.totalBilledAmount || pricePerMin) + totalCharge).toFixed(2));

      if (transactionId) {
        const walletTxRef = adminDb
          .collection('users')
          .doc(customerId)
          .collection('wallet_transactions')
          .doc(transactionId);
        transaction.update(walletTxRef, {
          amount: newTotalAmount,
        });
      } else {
        const walletTxRef = adminDb
          .collection('users')
          .doc(customerId)
          .collection('wallet_transactions')
          .doc();
        transaction.set(walletTxRef, {
          amount: newTotalAmount,
          type: 'debit',
          status: 'completed',
          date: new Date().toISOString(),
          description: `Consultation with ${consultationData?.astrologerName || 'Astrologer'}`,
          consultationId,
        });
        transaction.update(consultationRef, { transactionId: walletTxRef.id });
      }

      // Update consultation stats
      transaction.update(consultationRef, {
        billedMinutes: nextBilledMins,
        totalBilledAmount: newTotalAmount,
      });
    });

    return NextResponse.json({ success: true, remainingBalance });
  } catch (error: any) {
    console.error('Deduct minute error:', error);
    // Return a 402 Payment Required status to signal the client to disconnect
    if (error.message === 'Insufficient balance') {
      return NextResponse.json({ error: 'Insufficient balance' }, { status: 402 });
    }
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
