import { Field, ID, InputType, Int } from '@nestjs/graphql';
import { ApplicationStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const emptyStringToUndefined = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value,
);

const trimString = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value,
);

@InputType()
export class CreateJobApplicationInput {
  @Field(() => ID)
  @trimString
  @IsString()
  @MinLength(1)
  jobId: string;

  @Field()
  @trimString
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName: string;

  @Field()
  @trimString
  @IsEmail()
  @MaxLength(200)
  email: string;

  @Field()
  @trimString
  @IsString()
  @MinLength(5)
  @MaxLength(40)
  phone: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(120)
  location?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(120)
  currentRole?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(60)
  yearsExperience?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(60)
  noticePeriod?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(500)
  linkedinUrl?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(500)
  portfolioUrl?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  coverLetter?: string;

  @Field()
  @trimString
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(1000)
  resumeUrl: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(400)
  resumePublicId?: string;

  @Field()
  @trimString
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  resumeFileName: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(150)
  resumeMimeType?: string;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  resumeSize?: number;
}

@InputType()
export class UpdateJobApplicationInput {
  @Field(() => ApplicationStatus, { nullable: true })
  @IsOptional()
  @IsEnum(ApplicationStatus)
  status?: ApplicationStatus;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}
