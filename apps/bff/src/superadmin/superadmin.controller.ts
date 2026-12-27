import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { SuperadminLoginDto } from './dto';
import { SuperadminGuard } from './superadmin.guard';
import { SuperadminService } from './superadmin.service';

@Controller('superadmin')
export class SuperadminController {
  constructor(private readonly superadmin: SuperadminService) {}

  @Post('login')
  login(@Body() dto: SuperadminLoginDto) {
    return this.superadmin.login(dto.email, dto.password);
  }

  @Get('me')
  @UseGuards(SuperadminGuard)
  me(@Req() req: { superadmin?: { email?: string; typ?: string } }) {
    return req.superadmin;
  }
}
