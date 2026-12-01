variable "region" {
  description = "AWS region for all resources."
  type        = string
  default     = "ap-south-1"
}

variable "vpc_a_cidr" {
  description = "CIDR block for VPC A."
  type        = string
  default     = "10.10.0.0/16"

  validation {
    condition     = can(cidrhost(var.vpc_a_cidr, 0))
    error_message = "vpc_a_cidr must be a valid IPv4 CIDR."
  }
}

variable "public_subnet_cidr" {
  description = "CIDR block for the public subnet in VPC A (bastion)."
  type        = string
  default     = "10.10.1.0/24"

  validation {
    condition     = can(cidrhost(var.public_subnet_cidr, 0))
    error_message = "public_subnet_cidr must be a valid IPv4 CIDR."
  }
}

variable "private_a_cidr" {
  description = "CIDR block for the private subnet in VPC A (App-A)."
  type        = string
  default     = "10.10.2.0/24"

  validation {
    condition     = can(cidrhost(var.private_a_cidr, 0))
    error_message = "private_a_cidr must be a valid IPv4 CIDR."
  }
}

variable "vpc_b_cidr" {
  description = "CIDR block for VPC B."
  type        = string
  default     = "10.20.0.0/16"

  validation {
    condition     = can(cidrhost(var.vpc_b_cidr, 0))
    error_message = "vpc_b_cidr must be a valid IPv4 CIDR."
  }
}

variable "private_b_cidr" {
  description = "CIDR block for the private subnet in VPC B (App-B)."
  type        = string
  default     = "10.20.1.0/24"

  validation {
    condition     = can(cidrhost(var.private_b_cidr, 0))
    error_message = "private_b_cidr must be a valid IPv4 CIDR."
  }
}

variable "bastion_ip" {
  description = "Fixed private IP for the bastion host."
  type        = string
  default     = "10.10.1.10"
}

variable "app_a_ip" {
  description = "Fixed private IP for App-A."
  type        = string
  default     = "10.10.2.10"
}

variable "app_b_ip" {
  description = "Fixed private IP for App-B."
  type        = string
  default     = "10.20.1.10"
}

variable "instance_type" {
  description = "EC2 instance type for all instances."
  type        = string
  default     = "t3.micro"
}

variable "key_name" {
  description = "Name of an existing EC2 key pair (the .pem stays out of state)."
  type        = string
  default     = "ewb-lab"
}

variable "student_name" {
  description = "Student name used in default tags and resource naming."
  type        = string

  validation {
    condition     = length(trim(var.student_name, " ")) > 0
    error_message = "student_name must not be empty."
  }
}

variable "my_public_ip_cidr" {
  description = "Your public IPv4 as a /32 CIDR, used as the bastion SSH source."
  type        = string

  validation {
    condition     = can(cidrhost(var.my_public_ip_cidr, 0)) && split("/", var.my_public_ip_cidr)[1] == "32"
    error_message = "my_public_ip_cidr must be a valid IPv4 /32 CIDR (e.g. 203.0.113.5/32)."
  }

  validation {
    condition     = var.my_public_ip_cidr != "0.0.0.0/32"
    error_message = "my_public_ip_cidr must not be 0.0.0.0/32."
  }
}

variable "enable_peering" {
  description = "Set true to create the VPC peering connection and peering routes."
  type        = bool
  default     = false
}

variable "app_b_icmp_from_app_a_enabled" {
  description = "Whether App-B allows ICMP Echo from App-A (forward ping). Set false for the controlled-failure test."
  type        = bool
  default     = true
}
