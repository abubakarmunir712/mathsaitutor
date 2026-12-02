import { Global, Module } from '@nestjs/common';
import { AiService } from './ai.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Global()
@Module({
  providers: [{ provide: AiService, useFactory: (prisma: PrismaService) => new AiService(prisma), inject: [PrismaService] }],
  exports: [AiService],
})
export class AiModule {}
