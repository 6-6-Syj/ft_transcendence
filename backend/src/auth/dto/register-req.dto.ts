import {
  IsEmail,
  IsString,
  IsNotEmpty,
  Matches,
  MaxLength,
  Length,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class RegisterRequestDTO {
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 20)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'Username can only contain letters, numbers, "_" and "-".',
  })
  username: string;

  @IsNotEmpty()
  @IsEmail()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @MaxLength(254)
  email: string;

  @IsNotEmpty()
  @IsString()
  @Length(12, 128)
  password: string;
}
