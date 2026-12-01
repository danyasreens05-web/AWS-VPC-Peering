resource "aws_route_table" "rt_a_public" {
  vpc_id = aws_vpc.vpc_a.id

  tags = {
    Name  = local.rt_a_public
    Owner = var.student_name
  }
}

resource "aws_route_table" "rt_a_private" {
  vpc_id = aws_vpc.vpc_a.id

  tags = {
    Name  = local.rt_a_private
    Owner = var.student_name
  }
}

resource "aws_route_table" "rt_b_private" {
  vpc_id = aws_vpc.vpc_b.id

  tags = {
    Name  = local.rt_b_private
    Owner = var.student_name
  }
}

resource "aws_route_table_association" "a_public" {
  subnet_id      = aws_subnet.public_a.id
  route_table_id = aws_route_table.rt_a_public.id
}

resource "aws_route_table_association" "a_private" {
  subnet_id      = aws_subnet.private_a.id
  route_table_id = aws_route_table.rt_a_private.id
}

resource "aws_route_table_association" "b_private" {
  subnet_id      = aws_subnet.private_b.id
  route_table_id = aws_route_table.rt_b_private.id
}

# Local routes are added automatically by AWS when the route table is created.
# No aws_route resource needed for the VPC-local CIDR.

# IGW default route on the public table only
resource "aws_route" "a_public_default" {
  route_table_id         = aws_route_table.rt_a_public.id
  destination_cidr_block = "0.0.0.0/0"
  gateway_id             = aws_internet_gateway.igw_a.id
}
