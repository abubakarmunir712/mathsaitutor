/**
 * Admin tool: grant (or remove, with a negative number) credits, or reset a password.
 * Usage:
 *   npm run admin -- credits <email> <amount> [note]
 *   npm run admin -- reset-password <email> <newPassword>
 *   npm run admin -- make-admin <email>
 */
import bcrypt from 'bcryptjs';
import { createPrismaClient } from '../prisma/prisma.service.js';

const [cmd, email, arg, ...rest] = process.argv.slice(2);
const prisma = createPrismaClient();
try {
  const user = await prisma.user.findUnique({ where: { email: email?.toLowerCase() } });
  if (!user) throw new Error(`No user with email/username "${email}"`);
  if (cmd === 'credits') {
    const amount = Number(arg);
    if (!Number.isInteger(amount) || amount === 0) throw new Error('Amount must be a non-zero integer');
    const balance = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({ where: { id: user.id }, data: { creditBalance: { increment: amount } } });
      if (u.creditBalance < 0) throw new Error('Balance would go below zero');
      await tx.creditTransaction.create({
        data: { userId: user.id, type: 'admin_adjust', amount, balanceAfter: u.creditBalance, note: rest.join(' ') || 'Admin adjustment' },
      });
      return u.creditBalance;
    });
    console.log(`${email}: ${amount > 0 ? '+' : ''}${amount} credits → balance ${balance}`);
  } else if (cmd === 'reset-password') {
    if (!arg || arg.length < 6) throw new Error('New password must be at least 6 characters');
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(arg, 10) } });
    console.log(`Password reset for ${email}`);
  } else if (cmd === 'make-admin') {
    await prisma.user.update({ where: { id: user.id }, data: { role: 'admin' } });
    console.log(`${email} is now an admin`);
  } else {
    throw new Error('Unknown command. Use: credits | reset-password | make-admin');
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
