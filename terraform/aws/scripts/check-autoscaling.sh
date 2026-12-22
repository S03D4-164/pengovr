#!/bin/bash
# pengovr オートスケーリング状態確認スクリプト

set -euo pipefail

echo "=== ECS サービス状態 ==="
aws ecs describe-services \
  --cluster pengovr-cluster \
  --services pengovr-worker-service \
  --query 'services[0].{desiredCount:desiredCount,runningCount:runningCount,pendingCount:pendingCount,status:status}' \
  --output json

echo ""
echo "=== CloudWatch アラーム状態 ==="
aws cloudwatch describe-alarms \
  --alarm-names pengovr-queue-length-high pengovr-queue-length-low \
  --query 'MetricAlarms[].{Name:AlarmName,State:StateValue,StateReason:StateReason}' \
  --output json

echo ""
echo "=== オートスケーリング履歴（直近3件） ==="
aws application-autoscaling describe-scaling-activities \
  --service-namespace ecs \
  --resource-id service/pengovr-cluster/pengovr-worker-service \
  --max-items 3 \
  --query 'ScalingActivities[].{StatusCode:StatusCode,Description:Description,StartTime:StartTime}' \
  --output json
