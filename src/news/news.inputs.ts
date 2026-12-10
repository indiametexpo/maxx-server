import {
  Field,
  GraphQLISODateTime,
  InputType,
  PartialType,
} from '@nestjs/graphql';
import { PostStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDate,
  IsDefined,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
  registerDecorator,
  ValidationOptions,
} from 'class-validator';
import GraphQLJSON from 'graphql-type-json';

const emptyStringToUndefined = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value,
);

const toNullableDate = Transform(({ value }: { value: unknown }) => {
  if (value === null) return null;
  if (value === undefined || value === '') return undefined;
  return value instanceof Date ? value : new Date(String(value));
});

function IsRichNodeArray(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isRichNodeArray',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          if (!Array.isArray(value) || value.length === 0) {
            return false;
          }
          return value.every((item) => {
            if (!item || typeof item !== 'object' || Array.isArray(item)) {
              return false;
            }
            const nodeType = (item as Record<string, unknown>).type;
            return typeof nodeType === 'string' && nodeType.trim().length > 0;
          });
        },
        defaultMessage(): string {
          return 'body must be a non-empty array of RichNode objects each having a non-empty string "type"';
        },
      },
    });
  };
}

@InputType()
export class CreateNewsPostInput {
  @Field()
  @IsString()
  @MinLength(2)
  title: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  slug?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  metaTitle?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  metaDescription?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  badge?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  category?: string;

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  author?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  coverImage?: string;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  excerpt?: string;

  @Field(() => GraphQLJSON)
  @IsDefined()
  @IsArray()
  @IsRichNodeArray()
  body: Record<string, unknown>[];

  @Field(() => GraphQLISODateTime, { nullable: true })
  @toNullableDate
  @IsOptional()
  @IsDate()
  publishedAt?: Date;

  @Field({ nullable: true })
  @emptyStringToUndefined
  @IsOptional()
  @IsString()
  dateFormatted?: string;

  @Field(() => PostStatus, { nullable: true })
  @IsOptional()
  @IsEnum(PostStatus)
  status?: PostStatus;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relatedSlugs?: string[];
}

@InputType()
export class UpdateNewsPostInput extends PartialType(CreateNewsPostInput) {}
