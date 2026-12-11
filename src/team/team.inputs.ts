import { Field, InputType, Int, PartialType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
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
export class CreateTeamMemberInput {
  @Field()
  @trimString
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @Field()
  @trimString
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  role: string;

  @Field(() => String, { nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(100)
  department?: string | null;

  @Field()
  @trimString
  @IsString()
  @MinLength(5)
  @MaxLength(5000)
  bio: string;

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  highlights?: string[];

  @Field(() => String, { nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string | null;

  @Field(() => String, { nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsEmail()
  @MaxLength(200)
  email?: string | null;

  @Field(() => String, { nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(500)
  linkedinUrl?: string | null;

  @Field(() => String, { nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(500)
  instagramUrl?: string | null;

  @Field()
  @trimString
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  imageUrl: string;

  @Field(() => String, { nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  @MaxLength(400)
  imagePublicId?: string | null;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@InputType()
export class UpdateTeamMemberInput extends PartialType(CreateTeamMemberInput) {}
