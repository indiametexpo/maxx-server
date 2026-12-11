import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { existsSync } from 'fs';
import { join } from 'path';
import { ApplicationsModule } from './applications/applications.module';
import { AuthModule } from './auth/auth.module';
import { CareersModule } from './careers/careers.module';
import { CloudinaryModule } from './cloudinary/cloudinary.module';
import { ContactModule } from './contact/contact.module';
import { HealthModule } from './health/health.module';
import { NewsModule } from './news/news.module';
import { PrismaModule } from './prisma/prisma.module';
import { TeamModule } from './team/team.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: existsSync(join(process.cwd(), 'src'))
        ? join(process.cwd(), 'src/schema.gql')
        : true,
      sortSchema: true,
      playground: true,
      context: ({ req }: { req: unknown }) => ({ req }),
    }),
    PrismaModule,
    CloudinaryModule,
    HealthModule,
    AuthModule,
    NewsModule,
    CareersModule,
    ContactModule,
    ApplicationsModule,
    TeamModule,
  ],
})
export class AppModule {}
