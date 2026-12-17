<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('ritasi:sync-history --site=BDA,KJA --hours=12')->everyFifteenMinutes()->withoutOverlapping();
Schedule::command('cmsv6:sync-fleet')->hourly()->withoutOverlapping();
