import { IsInt, IsString, MaxLength, Min, MinLength, NotEquals } from 'class-validator';

export class AdjustStockDto {
  @IsInt()
  @Min(-1000000)
  @NotEquals(0)
  quantityChange: number;

  @IsString()
  @MinLength(3)
  @MaxLength(240)
  reason: string;
}