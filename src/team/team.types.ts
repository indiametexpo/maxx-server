import {
  Field,
  GraphQLISODateTime,
  ID,
  Int,
  ObjectType,
} from '@nestjs/graphql';

@ObjectType('TeamMember')
export class TeamMemberModel {
  @Field(() => ID)
  id: string;

  @Field()
  name: string;

  @Field()
  role: string;

  @Field(() => String, { nullable: true })
  department?: string | null;

  @Field()
  bio: string;

  @Field(() => [String])
  highlights: string[];

  @Field(() => String, { nullable: true })
  phone?: string | null;

  @Field(() => String, { nullable: true })
  email?: string | null;

  @Field(() => String, { nullable: true })
  linkedinUrl?: string | null;

  @Field(() => String, { nullable: true })
  instagramUrl?: string | null;

  @Field()
  imageUrl: string;

  @Field(() => String, { nullable: true })
  imagePublicId?: string | null;

  @Field(() => Int)
  displayOrder: number;

  @Field()
  isActive: boolean;

  @Field(() => GraphQLISODateTime)
  createdAt: Date;

  @Field(() => GraphQLISODateTime)
  updatedAt: Date;
}

@ObjectType()
export class PaginatedTeamMembers {
  @Field(() => [TeamMemberModel])
  items: TeamMemberModel[];

  @Field(() => Int)
  total: number;

  @Field(() => Int)
  page: number;

  @Field(() => Int)
  pageSize: number;

  @Field(() => Int)
  totalPages: number;
}
