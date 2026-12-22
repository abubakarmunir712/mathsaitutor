import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { CurrentUser, type AuthUser } from '../common/auth.js';
import { validate } from '../common/validate.js';
import { signupPolicySchema } from '../auth/signup-policy.js';
import { AdminGuard } from './admin.guard.js';
import {
  adjustSchema,
  AdminService,
  bulkSchema,
  listSchema,
  modelPriceSchema,
  newPackageSchema,
  packageSchema,
  passwordSchema,
  promoteSchema,
  rangeSchema,
  settingsSchema,
  suspendSchema,
} from './admin.service.js';

@Controller('admin')
@UseGuards(AdminGuard)
@SkipThrottle()
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  overview(@Query() query: unknown) {
    return this.admin.overview(validate(rangeSchema, query).days);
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
  adjust(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.admin.adjustCredits(me.id, id, validate(adjustSchema, body));
  }

  @Post('students/:id/password')
  @HttpCode(200)
  password(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.admin.resetPassword(me.id, id, validate(passwordSchema, body));
  }

  @Post('students/:id/suspend')
  @HttpCode(200)
  suspend(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.admin.setSuspended(me.id, id, validate(suspendSchema, body));
  }

  @Post('credits/bulk')
  @HttpCode(200)
  bulk(@CurrentUser() me: AuthUser, @Body() body: unknown) {
    return this.admin.bulkCredits(me.id, validate(bulkSchema, body));
  }

  @Get('payments')
  payments(@Query() query: unknown) {
    return this.admin.payments_list(validate(listSchema, query));
  }

  @Post('payments/:id/recheck')
  @HttpCode(200)
  recheck(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.recheckPayment(me.id, id);
  }

  @Get('packages')
  packages() {
    return this.admin.packages();
  }

  @Post('packages')
  createPackage(@CurrentUser() me: AuthUser, @Body() body: unknown) {
    return this.admin.createPackage(me.id, validate(newPackageSchema, body));
  }

  @Put('packages/:id')
  savePackage(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.admin.savePackage(me.id, id, validate(packageSchema, body));
  }

  @Get('signup-policy')
  signupPolicy() {
    return this.admin.signupPolicy();
  }

  @Put('signup-policy')
  saveSignupPolicy(@CurrentUser() me: AuthUser, @Body() body: unknown) {
    return this.admin.saveSignupPolicy(me.id, validate(signupPolicySchema, body));
  }

  @Get('pricing')
  pricing() {
    return this.admin.pricingOverview();
  }

  @Put('pricing/settings')
  settings(@CurrentUser() me: AuthUser, @Body() body: unknown) {
    return this.admin.saveSettings(me.id, validate(settingsSchema, body));
  }

  @Put('pricing/models/:model')
  saveModel(@CurrentUser() me: AuthUser, @Param('model') model: string, @Body() body: unknown) {
    return this.admin.saveModelPrice(me.id, model, validate(modelPriceSchema, body));
  }

  @Delete('pricing/models/:model')
  deleteModel(@CurrentUser() me: AuthUser, @Param('model') model: string) {
    return this.admin.deleteModelPrice(me.id, model);
  }

  @Get('activity')
  activity(@Query() query: unknown) {
    return this.admin.activity(validate(listSchema, query).page);
  }

  @Get('admins')
  admins() {
    return this.admin.admins();
  }

  @Post('admins')
  promote(@CurrentUser() me: AuthUser, @Body() body: unknown) {
    return this.admin.promote(me.id, validate(promoteSchema, body));
  }

  @Delete('admins/:id')
  demote(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.demote(me.id, id);
  }
}
