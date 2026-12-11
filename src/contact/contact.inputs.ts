import { Field, InputType } from '@nestjs/graphql';
import { ContactStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

const emptyStringToUndefined = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value,
);

const trimString = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value,
);

@InputType()
export class CreateContactSubmissionInput {
  @Field()
  @trimString
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @Field()
  @trimString
  @IsEmail()
  @MaxLength(200)
  email: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(150)
  company?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(200)
  subject?: string;

  @Field()
  @trimString
  @IsString()
  @MinLength(5)
  @MaxLength(5000)
  message: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(60)
  source?: string;
}

@InputType()
export class UpdateContactSubmissionInput {
  @Field(() => ContactStatus, { nullable: true })
  @IsOptional()
  @IsEnum(ContactStatus)
  status?: ContactStatus;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}
