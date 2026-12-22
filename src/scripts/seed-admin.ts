import { getRepository } from '@raymondfox/lite-orm';
import { connectDatabase, disconnectDatabase, executeMigrations } from '../infra/database';
import { Department, User } from '../entities';
import { hashPassword } from '../utils/auth.utils';

async function main() {
  const email = (process.env.ADMIN_EMAIL || process.argv[2] || '').trim().toLowerCase();
  const password = (process.env.ADMIN_PASSWORD || process.argv[3] || '').trim();
  const username =
    (process.env.ADMIN_USERNAME || process.argv[4] || email.split('@')[0] || 'admin').trim();

  if (!email || !password) {
    console.error(
      'Uso: ADMIN_EMAIL=admin@empresa.com ADMIN_PASSWORD=senha [ADMIN_USERNAME=admin] node dist/scripts/seed-admin.js',
    );
    process.exit(1);
  }

  await connectDatabase();
  await executeMigrations();

  try {
    const userRepo = getRepository(User);
    const deptRepo = getRepository(Department);

    const dept =
      (await deptRepo.findOne({ filters: { isActive: true } })) ||
      (await deptRepo.insert({
        name: 'Suporte',
        slug: 'suporte',
        color: '#3b82f6',
        isServiceable: true,
        isActive: true,
      }));

    const existing =
      (await userRepo.findOne({ filters: { email } })) ||
      (await userRepo.findOne({ filters: { username } }));

    const passwordHash = await hashPassword(password);

    if (existing) {
      await userRepo.update(
        { id: existing.id },
        {
          email,
          username: existing.username || username,
          passwordHash,
          role: 'admin',
          isActive: true,
          isEmailAllowed: true,
          isReset: false,
          departmentId: existing.departmentId || dept.id,
          department: existing.department || dept.name,
        },
      );
      console.log(`Admin atualizado com sucesso: ${email} (${existing.username || username})`);
    } else {
      await userRepo.insert({
        email,
        username,
        passwordHash,
        departmentId: dept.id,
        department: dept.name,
        role: 'admin',
        signatureEnabled: true,
        whatsappEnabled: false,
        phoneNumber: '',
        notifyOnDuty: false,
        notifyOnBusinessHours: false,
        webPushNotifyOnDuty: false,
        webPushNotifyOnBusinessHours: false,
        notifyClientMessages: true,
        isOnline: false,
        userStatus: 'offline',
        lastSeen: new Date(),
        isReset: false,
        isActive: true,
        isEmailAllowed: true,
        createdBy: 'seed-admin',
      });
      console.log(`Admin criado com sucesso: ${email} (${username})`);
    }
  } finally {
    await disconnectDatabase();
  }
}

main().catch((err) => {
  console.error('Erro ao criar admin:', err?.message || err);
  process.exit(1);
});
