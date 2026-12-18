import { Controller, Get, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import { USER_ROLES } from '../../../common/constants/roles.constants.js';
import { AdminUsersService } from '../services/admin-users.service.js';
import { UpdateUserStatusDto } from '../dto/users.dto.js';
import { ListUsersQueryDto } from '../dto/list-users-query.dto.js';
import { PaginatedUsersResponseDto, UserStatusResponseDto } from '../../users/types/user.type.js';

@Controller('api/v1/admin/users')
@UseGuards(AuthGuard('admin-jwt'), RolesGuard)
@Roles(USER_ROLES.ADMIN)
export class AdminUsersController {
  constructor(private readonly adminUsersService: AdminUsersService) {}

  @Get()
  async listUsers(
    @Query() query: ListUsersQueryDto,
  ): Promise<PaginatedUsersResponseDto> {
    const pageNum = query.page ?? 1;
    const limitNum = query.limit ?? 10;
    return this.adminUsersService.listUsers(pageNum, limitNum, query.role);
  }

  @Patch(':id/status')
  async updateUserStatus(
    @Param('id') id: string,
    @Body() updateDto: UpdateUserStatusDto,
  ): Promise<UserStatusResponseDto> {
    return this.adminUsersService.updateUserStatus(id, updateDto);
  }
}
