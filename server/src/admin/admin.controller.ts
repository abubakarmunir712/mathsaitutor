import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { validate } from '../common/validate.js';
import { AdminGuard } from './admin.guard.js';
import { adjustSchema, AdminService, listSchema, modelPriceSchema, passwordSchema, settingsSchema } from './admin.service.js';

@Controller('admin')
@UseGuards(AdminGuard)
@SkipThrottle()
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('students')
  students(@Query() query: unknown) {
    return this.admin.students(validate(listSchema, query));
  }

  @Get('students/:id')
  student(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.student(id);
  }

  @Post('students/:id/credits')
  @HttpCode(200)
  adjust(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.admin.adjustCredits(id, validate(adjustSchema, body));
  }

  @Post('students/:id/password')
  @HttpCode(200)
  password(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.admin.resetPassword(id, validate(passwordSchema, body));
  }

  @Get('payments')
  payments(@Query() query: unknown) {
    return this.admin.payments(validate(listSchema, query));
  }

  @Get('pricing')
  pricing() {
    return this.admin.pricingOverview();
  }

  @Put('pricing/settings')
  settings(@Body() body: unknown) {
    return this.admin.saveSettings(validate(settingsSchema, body));
  }

  @Put('pricing/models/:model')
  saveModel(@Param('model') model: string, @Body() body: unknown) {
    return this.admin.saveModelPrice(model, validate(modelPriceSchema, body));
  }

  @Delete('pricing/models/:model')
  deleteModel(@Param('model') model: string) {
    return this.admin.deleteModelPrice(model);
  }
}
