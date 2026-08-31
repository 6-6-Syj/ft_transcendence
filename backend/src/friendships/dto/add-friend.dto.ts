import { IsInt, Min } from 'class-validator';

export class AddFriendDto {
  @IsInt()
  @Min(1)
  receiverId: number;
}