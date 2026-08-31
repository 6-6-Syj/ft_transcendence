import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches } from 'class-validator';

export class UpdateUserDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(3, 20)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'Username can only contain letters, numbers, "_" and "-".',
  })
  username?: string;
}
