import {
  Field,
  GraphQLISODateTime,
  InputType,
  PartialType,
} from '@nestjs/graphql';
import { EmploymentType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDate,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  MinLength,
} from 'class-validator';

const emptyStringToUndefined = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value,
);

const toNullableDate = Transform(({ value }: { value: unknown }) => {
  if (value === null) return null;
  if (value === undefined || value === '') return undefined;
  return value instanceof Date ? value : new Date(String(value));
});

@InputType()
export class CreateJobPostingInput {
  @Field()
  @IsString()
  @MinLength(2)
  title: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  slug?: string;

  @Field()
  @IsString()
  @MinLength(1)
  department: string;

  @Field()
  @IsString()
  @MinLength(1)
  location: string;

  @Field(() => EmploymentType)
  @IsEnum(EmploymentType)
  employmentType: EmploymentType;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  workplaceType?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  salaryRange?: string;

  @Field()
  @IsString()
  @MinLength(2)
  summary: string;

  @Field()
  @IsString()
  @MinLength(2)
  description: string;

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requirements?: string[];

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  benefits?: string[];

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  applyUrl?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsEmail()
  applyEmail?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @Field(() => GraphQLISODateTime, { nullable: true })
  @toNullableDate
  @IsOptional()
  @IsDate()
  publishedAt?: Date;

  @Field(() => GraphQLISODateTime, { nullable: true })
  @toNullableDate
  @IsOptional()
  @IsDate()
  closingDate?: Date;
}

@InputType()
export class UpdateJobPostingInput extends PartialType(CreateJobPostingInput) {}
