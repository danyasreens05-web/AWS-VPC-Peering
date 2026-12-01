resource "aws_security_group" "bastion" {
  name        = local.sg_bastion
  description = "Bastion SG: SSH restricted to student public IP /32."
  vpc_id      = aws_vpc.vpc_a.id

  tags = {
    Name  = local.sg_bastion
    Owner = var.student_name
  }
}

resource "aws_security_group" "app_a" {
  name        = local.sg_app_a
  description = "App-A SG: SSH from bastion, ICMP from App-B."
  vpc_id      = aws_vpc.vpc_a.id

  tags = {
    Name  = local.sg_app_a
    Owner = var.student_name
  }
}

resource "aws_security_group" "app_b" {
  name        = local.sg_app_b
  description = "App-B SG: SSH from bastion, ICMP from App-A."
  vpc_id      = aws_vpc.vpc_b.id

  tags = {
    Name  = local.sg_app_b
    Owner = var.student_name
  }
}

# --- Bastion ingress: SSH 22 from student public IP /32 ---
resource "aws_vpc_security_group_ingress_rule" "bastion_ssh" {
  security_group_id        = aws_security_group.bastion.id
  description              = "SSH from student public IP only."
  ip_protocol              = "tcp"
  from_port                = 22
  to_port                  = 22
  cidr_ipv4                = var.my_public_ip_cidr
}

# --- App-A ingress: SSH from bastion, ICMP from App-B ---
resource "aws_vpc_security_group_ingress_rule" "app_a_ssh" {
  security_group_id        = aws_security_group.app_a.id
  description              = "SSH from the bastion private IP only."
  ip_protocol              = "tcp"
  from_port                = 22
  to_port                  = 22
  cidr_ipv4                = "${var.bastion_ip}/32"
}

resource "aws_vpc_security_group_ingress_rule" "app_a_icmp_from_b" {
  security_group_id        = aws_security_group.app_a.id
  description              = "ICMP Echo Request from App-B (reverse ping)."
  ip_protocol              = "icmp"
  from_port                = 8
  to_port                  = 0
  cidr_ipv4                = "${var.app_b_ip}/32"
}

# --- App-B ingress: SSH from bastion, ICMP from App-A (toggleable) ---
resource "aws_vpc_security_group_ingress_rule" "app_b_ssh" {
  security_group_id        = aws_security_group.app_b.id
  description              = "SSH from the bastion private IP only."
  ip_protocol              = "tcp"
  from_port                = 22
  to_port                  = 22
  cidr_ipv4                = "${var.bastion_ip}/32"
}

resource "aws_vpc_security_group_ingress_rule" "app_b_icmp_from_a" {
  count                    = var.app_b_icmp_from_app_a_enabled ? 1 : 0
  security_group_id        = aws_security_group.app_b.id
  description              = "ICMP Echo Request from App-A (forward ping)."
  ip_protocol              = "icmp"
  from_port                = 8
  to_port                  = 0
  cidr_ipv4                = "${var.app_a_ip}/32"
}

# --- Egress: allow all (one per SG) ---
resource "aws_vpc_security_group_egress_rule" "bastion_egress" {
  security_group_id = aws_security_group.bastion.id
  description       = "Allow all egress."
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_vpc_security_group_egress_rule" "app_a_egress" {
  security_group_id = aws_security_group.app_a.id
  description       = "Allow all egress."
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_vpc_security_group_egress_rule" "app_b_egress" {
  security_group_id = aws_security_group.app_b.id
  description       = "Allow all egress."
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}
