import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { loginSchema, registerSchema, type User } from "@servigastro/shared";
import { StoreService } from "../../core/db/store.service";
import {
  AuthCryptoService,
  type SessionPayload,
} from "../../core/security/auth-crypto.service";

@Injectable()
export class AuthService {
  constructor(
    private readonly store: StoreService,
    private readonly authCrypto: AuthCryptoService
  ) {}

  getMe(session: SessionPayload | null) {
    if (!session) {
      return { user: null, tenant: null };
    }
    const db = this.store.read();
    const user = db.users.find((u) => u.id === session.userId && u.active);
    if (!user) {
      return { user: null, tenant: null };
    }
    const tenant =
      db.tenants.find((t) => t.id === user.tenantId) ?? db.tenants[0];
    return { user: this.authCrypto.toPublicUser(user), tenant };
  }

  login(body: unknown) {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || "Datos inválidos"
      );
    }

    const { email, password } = parsed.data;
    const db = this.store.read();
    const user = db.users.find(
      (u) => u.email.toLowerCase() === email && u.active
    );
    if (!user || !this.authCrypto.verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException("Correo o contraseña incorrectos");
    }

    const publicUser = this.authCrypto.toPublicUser(user);
    const tenant =
      db.tenants.find((t) => t.id === user.tenantId) ?? db.tenants[0];
    const token = this.authCrypto.createSessionToken(publicUser);

    return { user: publicUser, tenant, token };
  }

  register(body: unknown) {
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || "Datos inválidos"
      );
    }

    const { name, email, password, phone } = parsed.data;
    const db = this.store.read();
    const exists = db.users.some((u) => u.email.toLowerCase() === email);
    if (exists) {
      throw new ConflictException(
        "Ya existe una cuenta registrada con ese correo"
      );
    }

    const tenant = db.tenants[0];
    const mainBranch =
      db.branches.find((b) => b.tenantId === tenant.id && b.isMain) ??
      db.branches[0];

    const newUser: User = {
      id: this.store.generateId("usr"),
      tenantId: tenant.id,
      branchId: mainBranch.id,
      name,
      email,
      passwordHash: this.authCrypto.hashPassword(password),
      role: "customer",
      phone: phone || "",
      active: true,
      termsAcceptedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };

    this.store.mutate((state) => {
      state.users.push(newUser);
    });

    this.store.appendAudit({
      tenantId: tenant.id,
      userId: newUser.id,
      userName: newUser.name,
      action: "USER_REGISTERED",
      entity: "user",
      entityId: newUser.id,
      details: { role: newUser.role, termsAccepted: true },
    });

    const publicUser = this.authCrypto.toPublicUser(newUser);
    const token = this.authCrypto.createSessionToken(publicUser);

    return { user: publicUser, tenant, token };
  }
}
