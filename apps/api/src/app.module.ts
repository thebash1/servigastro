import { Module } from "@nestjs/common";
import { EventEmitterModule } from "@nestjs/event-emitter";
import { CoreModule } from "./core/core.module";
import { RealtimeModule } from "./realtime/realtime.module";
import { AuthModule } from "./modules/auth/auth.module";
import { MenuModule } from "./modules/menu/menu.module";
import { OrdersModule } from "./modules/orders/orders.module";
import { CashierModule } from "./modules/cashier/cashier.module";
import { InvoicesModule } from "./modules/invoices/invoices.module";
import { AdminModule } from "./modules/admin/admin.module";
import { HealthModule } from "./modules/health/health.module";

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    CoreModule,
    RealtimeModule,
    AuthModule,
    MenuModule,
    OrdersModule,
    CashierModule,
    InvoicesModule,
    AdminModule,
    HealthModule,
  ],
})
export class AppModule {}
